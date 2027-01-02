import { ArrowDown, BellRing, Camera, CircleAlert, Hash, Mail, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Blister from '../components/Blister.jsx';
import { InstallBanner } from '../components/InstallButton.jsx';
import MedicineCard from '../components/MedicineCard.jsx';
import ScanDemo, { exampleScan } from '../components/ScanDemo.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import SiteHeader from '../components/SiteHeader.jsx';
import { Accordion, LoadError } from '../components/ui.jsx';
import { useAccount } from '../lib/account.jsx';
import { api, imageUrl } from '../lib/api.js';
import { BUCKETS, bucketOf, fullDate } from '../lib/dates.js';
import '../styles/landing.css';
import { trackSpotlight, useLoad, useReflow, useReveal, useTitle } from '../lib/hooks.js';

const EXAMPLES = [
  ['Cetirizine 10', -4, 3, 'strips', 'Cabinet B'],
  ['Tetanus vaccine', 5, 6, 'vials', 'Fridge, top shelf'],
  ['Lidocaine 2%', 24, 12, 'vials', 'Cabinet A'],
  ['Amoxicillin 500', 45, 18, 'strips', 'Cabinet B'],
  ['Paracetamol 650', 204, 40, 'strips', 'Cabinet B'],
  ['Insulin glargine', 262, 5, 'boxes', 'Fridge, door'],
];
const REMINDER_DAYS = [90, 60, 30, 15, 7];
const EXAMPLE_EXPIRY = 120;
const FIND_EXAMPLE = [
  { store: 'City Medical Store', area: 'Main Market', km: 0.8, mrp: 34, inStock: true },
  { store: 'Health Plus Pharmacy', area: 'Station Road', km: 1.6, mrp: 30, inStock: true },
  { store: 'Family Chemist', area: 'Civil Lines', km: 2.9, mrp: 32, inStock: true },
  { store: 'Corner Pharmacy', area: 'Old Bazaar', km: 0.5, mrp: 31, inStock: false },
];

const STEPS = [
  [Camera, 'Photograph the pack', 'A strip, box or vial, up to 3 photos. Add the back if the dates are there.'],
  [Hash, 'Add how many you have', 'The name, batch and dates are read and saved for you. Add the quantity and, if you like, where it is kept.'],
  [BellRing, 'Get reminded in time', 'In the app, and by email at 9 in the morning, 7 days before expiry unless you choose otherwise.'],
];
const PLACES = [
  ['Clinics and dental practices', 'Vaccines, anaesthetics and fillers cost a lot and are easy to forget at the back of a fridge. See which vial to use first.'],
  ['Medicine shops', 'Spot stock that is 30 to 60 days from expiry, while there may still be time to return it to the supplier.'],
  ['Nursing homes and labs', 'Record the batch and the cabinet, fridge or room for every item, then search for it when you need it.'],
  ['Homes', 'Keep the family medicine box in order, including the strip someone opened last year and put back.'],
];
const PRIVACY = [
  ['Your photos stay in your account', 'Other PingPharma users cannot open them. The pack is read by our own reader or, when that is switched on, by an outside AI service.'],
  ['No patient records', 'PingPharma keeps medicines, quantities and dates. It never asks who a medicine is for.'],
  ['Delete everything, any time', 'Deleting your account removes your medicines, photos and reminders for good.'],
];
const QUESTIONS = [
  ['Do I have to type anything?', 'Usually just the quantity. You can correct any detail before saving, and add the price, supplier, location or notes if they help you.'],
  ['The pack only shows a month and year. Which day counts?', 'The last day of that month. EXP 08/2027 is treated as 31 August 2027.'],
  ['What if a photo cannot be read?', 'You can take another one, or type the details from the pack yourself. The reminders work the same way.'],
  ['Can one medicine have its own reminder?', 'Yes. Set a different number of days when you add or edit it. Everything else keeps your usual setting.'],
  ['What happens when I use some of it?', 'Open the medicine and enter how much you used. The quantity goes down, and reminders stop when it is finished.'],
  ['Can I get reminders on WhatsApp?', 'On plans that include it. Reminders in the app and by email need no plan.'],
  ['Can other people see my stock?', 'Only if you want them to. Your stock stays private until you save a full store address on the Profile page. That turns on public visibility, and people searching for a medicine see the store, the price and whether it is in stock. You can turn it off there any time.'],
  ['Do I need to install an app?', 'No. PingPharma runs in the browser on your phone or computer.'],
];

function useExamples() {
  return useMemo(() => {
    const now = new Date();
    const at = (months, days) => new Date(Date.UTC(now.getFullYear(), now.getMonth() + months, days));
    const iso = (days) => at(0, now.getDate() + days).toISOString().slice(0, 10);
    return {
      iso,
      scan: exampleScan(),
      shelf: EXAMPLES.map(([name, daysLeft, quantity, unit, location]) => ({ id: name, name, daysLeft, quantity, unit, location, batchNo: '', status: 'active', expiryDate: iso(daysLeft), expiryPrecision: 'day' })),
    };
  }, []);
}

function ShelfDemo({ medicines, today, isDemo, loading, error, onRetry }) {
  const [filter, setFilter] = useState(null);
  const shown = medicines.filter(({ daysLeft, expiryDate }) => !filter || bucketOf(daysLeft) === filter || (daysLeft >= 0 && expiryDate.startsWith(filter)));
  const revealRef = useRef(null);
  const revealSignature = shown.map(({ id }) => id).join('|');
  const cards = useReflow(filter);
  useEffect(() => {
    const items = revealRef.current?.querySelectorAll('.shelf-enter:not(.seen)');
    if (!items?.length) return undefined;
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('seen');
      observer.unobserve(entry.target);
    }), { threshold: 0.15 });
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [loading, revealSignature, error]);
  return (
    <section className="shelf-demo" aria-labelledby="shelf" ref={revealRef}>
      <div className="section-head">
        <h2 id="shelf">See what needs using first</h2>
        <p className="muted">
          Each pocket is a month, and the number is how many medicines expire in it.{' '}
          {isDemo ? 'This is an example shelf, so press a pocket or a group to try it.' : 'Press a pocket or a group to filter your medicines.'}
        </p>
      </div>
      {error ? <LoadError error={error} onRetry={onRetry} /> : loading ? (
        <div className="shelf-preview-loading" aria-busy="true" aria-label="Loading your shelf">
          <div className="skeleton" style={{ height: 152, marginBottom: 20 }} />
          <div className="skeleton" style={{ height: 48, maxWidth: 650, marginBottom: 20 }} />
          <div className="skeleton" style={{ height: 276 }} />
        </div>
      ) : (
        <>
          <Blister today={today} medicines={medicines} selected={filter} onSelect={setFilter} animated />
          <div className="chips" role="group" aria-label={isDemo ? 'Filter the example shelf' : 'Filter your shelf preview'}>
            <button type="button" className="chip shelf-enter" style={{ '--i': 12 }} aria-pressed={!filter} onClick={() => setFilter(null)}>All</button>
            {BUCKETS.map(({ id, label }, i) => (
              <button key={id} type="button" className="chip shelf-enter" style={{ '--i': 13 + i }} aria-pressed={filter === id} onClick={() => setFilter(filter === id ? null : id)}>
                <span className="dot" aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
          <div className="demo-cards" ref={cards} onPointerMove={trackSpotlight}>
            {shown.map((medicine, i) => (
              <MedicineCard
                key={medicine.id}
                medicine={medicine}
                image={medicine.images?.[0] && imageUrl(medicine.images[0])}
                className="shelf-enter"
                style={{ '--i': 19 + Math.min(i, 8) }}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ReminderDemo({ iso, daysBefore, isDemo }) {
  const [days, setDays] = useState(daysBefore);
  useEffect(() => setDays(daysBefore), [daysBefore]);
  const toggle = (day) => setDays(days.includes(day) ? days.filter((value) => value !== day) : [...days, day].sort((a, b) => b - a));
  const list = useReflow(days.join());
  return (
    <section className="split reminder-demo" aria-labelledby="reminders">
      <div className="split-text">
        <h2 id="reminders">Choose when you hear about it</h2>
        <p className="muted">
          {isDemo
            ? 'Every account starts with one reminder, 7 days before expiry. Add earlier ones if you need time to use the stock or send it back.'
            : 'These are your saved reminder settings. Change them any time in Settings.'}
        </p>
        <fieldset className="chips" disabled={!isDemo}>
          <legend>{isDemo ? 'Try it: days before expiry' : 'Your reminders: days before expiry'}</legend>
          {REMINDER_DAYS.map((day) => {
            const on = days.includes(day);
            return <button key={day} type="button" className="chip num" aria-pressed={on} disabled={isDemo && on && days.length === 1} onClick={() => toggle(day)}>{day}</button>;
          })}
        </fieldset>
      </div>
      <div className="panel plan">
        <h3>Tetanus vaccine</h3>
        <ol ref={list} aria-live="polite">
          {days.map((day) => (
            <li key={day} data-flip={day}>
              <Mail size={18} aria-hidden="true" />
              <strong className="num">{fullDate(iso(EXAMPLE_EXPIRY - day))}</strong>
              <span className="muted num">{day} {day === 1 ? 'day' : 'days'} before</span>
            </li>
          ))}
          <li className="plan-end" data-flip="end">
            <span className="dot expired" aria-hidden="true" />
            <strong className="num">{fullDate(iso(EXAMPLE_EXPIRY))}</strong>
            <span>Expires</span>
          </li>
        </ol>
      </div>
    </section>
  );
}

function UnclearDate() {
  return (
    <section className="split flip" aria-labelledby="unclear">
      <div className="split-text">
        <h2 id="unclear">When a date is hard to read, it asks you</h2>
        <p className="muted">Some strips have the date pressed into shiny foil with no ink. Glare and curves make it worse.</p>
        <p className="muted">PingPharma does not quietly guess. It shows a close-up of the date beside what it read, and will not save until you confirm it.</p>
      </div>
      <figure className="panel unclear">
        <div className="unclear-media">
          <img
            src="/blur%20expiry%20date.jpg"
            alt="Close-up of a smudged expiry date reading 23/03/2023"
            width="267"
            height="138"
            loading="lazy"
          />
        </div>
        <figcaption>
          <span>
            <span className="small muted">Expiry date</span>
            <strong className="num">23 Mar 2023</strong>
          </span>
          <span className="tag watch"><CircleAlert size={16} aria-hidden="true" /> Waiting for you to confirm</span>
        </figcaption>
      </figure>
    </section>
  );
}

function FindSection({ user }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [sort, setSort] = useState('km');
  const list = useReflow(sort);
  const stores = [...FIND_EXAMPLE].sort((a, b) => b.inStock - a.inStock || a[sort] - b[sort]);
  const submit = (event) => {
    event.preventDefault();
    navigate(name.trim() ? `/find?q=${encodeURIComponent(name.trim())}` : '/find');
  };
  return (
    <section className="split find-section" aria-labelledby="find">
      <div className="split-text">
        <h2 id="find">Find a medicine at a store near you</h2>
        <p className="muted">Search by brand or ingredient, add your area or pincode, and see which medical stores have it, at what MRP and how far away. You do not need an account.</p>
        <form role="search" onSubmit={submit}>
          <div className="search">
            <Search size={20} aria-hidden="true" />
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Medicine name" aria-label="Medicine name" autoComplete="off" enterKeyHint="search" />
          </div>
          <button type="submit" className="btn btn-primary">Search</button>
        </form>
        <p className="muted small">Run a medical store? <Link to={user ? '/profile' : '/register'}>Let people find your store</Link>.</p>
      </div>
      <div className="panel find-example">
        <div className="find-example-head">
          <div>
            <h3>Paracetamol 650</h3>
            <p className="muted small">Example results</p>
          </div>
          <div className="chips" role="group" aria-label="Sort the example results">
            {[['km', 'Nearest'], ['mrp', 'Lowest MRP']].map(([id, label]) => (
              <button key={id} type="button" className="chip" aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>
            ))}
          </div>
        </div>
        <ul ref={list}>
          {stores.map(({ store, area, km, mrp, inStock }) => (
            <li key={store} data-flip={store}>
              <div>
                <strong>{store}</strong>
                <span className="muted small">{area}, {km} km</span>
              </div>
              <div>
                {inStock && <span className="num"><span className="muted small">MRP</span> <strong>₹{mrp}</strong></span>}
                <span className={`tag ${inStock ? 'safe' : ''}`}>{inStock ? 'In stock' : 'Out of stock'}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function Landing() {
  useTitle('');
  const { user } = useAccount();
  const { iso, scan, shelf } = useExamples();
  const { data: shelfData, error: shelfError, loading: shelfLoading, reload: reloadShelf } = useLoad(
    () => user ? api('/medicines') : Promise.resolve(null),
    [user],
  );
  const reminderPreview = useMemo(() => {
    const savedDays = user?.reminders?.daysBefore?.filter((day) => REMINDER_DAYS.includes(day)).sort((a, b) => b - a);
    return {
      daysBefore: savedDays?.length ? savedDays : REMINDER_DAYS,
      isDemo: !savedDays?.length,
    };
  }, [user]);
  const page = useReveal();
  const hasShelf = Boolean(user && shelfData?.medicines?.length);
  const shelfPreviewLoading = user === undefined || Boolean(user && shelfLoading && !shelfData);
  // Links from other pages, such as /#faq, arrive before the section exists, so the browser cannot scroll there itself.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
    // Only on arrival: links on this page scroll by themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const start = user ? '/shelf' : '/register';
  const startLabel = user ? 'Open my shelf' : 'Start your shelf';
  return (
    <>
      <SiteHeader />
      <main ref={page} className="landing-main">
        <section className="hero">
          <div className="landing-wrap hero-grid">
            <div className="hero-text">
              <h1>Find medicines nearby. Track expiry dates.</h1>
              <p>Search nearby medical stores to see who has the medicine you need in stock—or photograph a pack to save dates and get reminded before it expires.</p>
              <div className="hero-actions">
                <Link className="btn btn-light btn-large" to={start}><Camera size={20} /> {startLabel}</Link>
                <a className="btn btn-ghost btn-large" href="#how">See how it works</a>
              </div>
            </div>
            <ScanDemo {...scan} />
          </div>
          <a className="scroll-cue" href="#find" aria-label="Scroll down"><ArrowDown size={20} strokeWidth={1.8} aria-hidden="true" /></a>
        </section>
        <div className="landing-wrap">
          <FindSection user={user} />
          <section className="steps" aria-labelledby="how">
            <h2 id="how">From pack to reminder in three steps</h2>
            <ol>
              {STEPS.map(([Icon, title, text], i) => (
                <li key={title} className="reveal-item step-card" style={{ '--i': i }}>
                  <div className="step-card-head">
                    <span className="step-icon"><Icon size={25} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className="step-number">0{i + 1}</span>
                  </div>
                  <h3>{title}</h3>
                  <p className="muted">{text}</p>
                </li>
              ))}
            </ol>
          </section>
          <ShelfDemo
            medicines={hasShelf ? shelfData.medicines : shelf}
            today={hasShelf ? shelfData.today : iso(0)}
            isDemo={!hasShelf}
            loading={shelfPreviewLoading}
            error={user && shelfError && !shelfData ? shelfError : null}
            onRetry={reloadShelf}
          />
          <UnclearDate />
          <ReminderDemo iso={iso} {...reminderPreview} />
        </div>
        <section className="who" aria-labelledby="who">
          <div className="landing-wrap">
            <h2 id="who">For any shelf with medicine on it</h2>
            <dl>
              {PLACES.map(([place, text], i) => (
                <div key={place} className="reveal-item" style={{ '--i': i }}>
                  <dt>{place}</dt>
                  <dd className="muted">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <div className="landing-wrap">
          <section className="privacy" aria-labelledby="privacy">
            <h2 id="privacy">Your stock is your business</h2>
            <ul>
              {PRIVACY.map(([title, text], i) => (
                <li key={title} className="reveal-item" style={{ '--i': i }}>
                  <h3>{title}</h3>
                  <p className="muted">{text}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="faq" aria-labelledby="faq">
            <h2 id="faq">Good to know</h2>
            <div>{QUESTIONS.map(([question, answer]) => <Accordion key={question} title={question}><p className="muted">{answer}</p></Accordion>)}</div>
          </section>
          <InstallBanner />
        </div>
        <section className="closing">
          <div className="landing-wrap">
            <h2>Start with the medicine nearest to you</h2>
            <Link className="btn btn-light btn-large" to={start}><Camera size={20} /> {startLabel}</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
