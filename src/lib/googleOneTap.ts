import { auth, signInWithGoogleIdToken } from './firebase';

const EXPLICIT_LOGOUT_KEY = 'peaceverse_explicit_logout';
let scriptPromise: Promise<boolean> | null = null;
let initializedForClientId: string | null = null;
let lastPromptAt = 0;

function loadGoogleIdentityScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as any).google?.accounts?.id) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as any).google?.accounts?.id)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean((window as any).google?.accounts?.id));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return scriptPromise;
}

async function resolveGoogleClientId(): Promise<string> {
  const fromEnv = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (fromEnv.endsWith('.apps.googleusercontent.com')) return fromEnv;

  try {
    const resp = await fetch('/api/public/auth-config', { cache: 'no-store' });
    if (!resp.ok) return '';
    const data = await resp.json().catch(() => null);
    const id = String(data?.googleClientId || '').trim();
    return id.endsWith('.apps.googleusercontent.com') ? id : '';
  } catch {
    return '';
  }
}

/**
 * Automatically detects the Gmail/Google account already open on the user's phone
 * via Google Identity Services (FedCM / One Tap with auto_select) and signs them into
 * Firebase Auth without showing any login wall or asking them to type email/password.
 */
export async function tryAutoGoogleOneTapSignIn(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (auth.currentUser) return;

  try {
    if (localStorage.getItem(EXPLICIT_LOGOUT_KEY) === 'true') {
      return;
    }
  } catch {}

  const now = Date.now();
  if (now - lastPromptAt < 12000) return;

  const clientId = await resolveGoogleClientId();
  if (!clientId) return;

  lastPromptAt = now;
  const loaded = await loadGoogleIdentityScript();
  const gsi = (window as any).google?.accounts?.id;
  if (!loaded || !gsi) return;

  if (initializedForClientId !== clientId) {
    gsi.initialize({
      client_id: clientId,
      auto_select: true,
      cancel_on_tap_outside: false,
      context: 'signin',
      itp_support: true,
      use_fedcm_for_prompt: true,
      callback: async (response: { credential?: string }) => {
        if (response?.credential && !auth.currentUser) {
          await signInWithGoogleIdToken(response.credential);
        }
      },
    });
    initializedForClientId = clientId;
  }

  try {
    gsi.prompt();
  } catch {}
}
