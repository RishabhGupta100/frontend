import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from './ui.jsx';

const INSTALLED_KEY = 'pp_installed';

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    window.navigator.standalone === true ||
    document.referrer.startsWith('android-app://'));

const readInstalled = () => {
  if (typeof window === 'undefined') return false;
  if (isStandalone()) return true;
  try {
    return localStorage.getItem(INSTALLED_KEY) === '1';
  } catch {
    return false;
  }
};

const writeInstalled = (value) => {
  try {
    if (value) localStorage.setItem(INSTALLED_KEY, '1');
    else localStorage.removeItem(INSTALLED_KEY);
  } catch {
    // Ignore storage failures in private browsing.
  }
};

// Captured once at module level so navigating between pages never loses the browser's install prompt.
let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    // Browser only fires this when the app is not currently installed.
    writeInstalled(false);
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    writeInstalled(true);
    notify();
  });
}

const isIos = () =>
  typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Tracks whether the PWA is already installed (or running inside the installed app) and exposes the install action. */
export function useInstall() {
  const toast = useToast();
  const [installed, setInstalled] = useState(readInstalled);
  const [ready, setReady] = useState(Boolean(deferredPrompt));

  useEffect(() => {
    const sync = () => {
      setInstalled(readInstalled());
      setReady(Boolean(deferredPrompt));
    };
    listeners.add(sync);
    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', sync);
    return () => {
      listeners.delete(sync);
      mq.removeEventListener?.('change', sync);
    };
  }, []);

  const install = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        deferredPrompt = null;
        writeInstalled(true);
      }
      notify();
      return;
    }
    if (isIos()) toast('Tap Share, then "Add to Home Screen"');
    else toast('Open browser menu and tap "Install app"');
  };

  return { installed, ready, install };
}

/** Button that installs the React PWA onto the user's phone or desktop. Hidden once installed. */
export default function InstallButton({ className = 'install-btn', label = 'Install', iconSize = 17 }) {
  const { installed, ready, install } = useInstall();
  if (installed) return null;

  return (
    <button
      type="button"
      className={`btn ${className}`}
      onClick={install}
      aria-label="Install PingPharma app"
      title={ready ? 'Install PingPharma app' : 'Download app'}
    >
      <Download size={iconSize} strokeWidth={2.2} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

/** Landing-page app install card. Hidden completely once the app is installed or opened in standalone mode. */
export function InstallBanner() {
  const { installed } = useInstall();
  if (installed) return null;

  return (
    <section className="install-banner" aria-labelledby="install-app">
      <img src="/icon-192.png" alt="" width="56" height="56" loading="lazy" />
      <div className="install-banner-text">
        <h2 id="install-app">Get the PingPharma app</h2>
        <p className="muted">Install it on your phone or computer for one-tap access and full-screen view. Works on Android, iPhone and desktop—no app store needed.</p>
      </div>
      <InstallButton className="btn-primary btn-large install-banner-btn" label="Install app" iconSize={19} />
    </section>
  );
}
