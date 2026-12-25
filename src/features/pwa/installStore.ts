import { atom } from 'nanostores';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __sahmaInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

const PROMPT_EVENT = 'sahma:install-prompt-change';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as { standalone?: boolean }).standalone)
  );
}

export const canInstallApp = atom(false);
export const appInstalled = atom(detectStandalone());

function syncFromWindow(): void {
  canInstallApp.set(Boolean(window.__sahmaInstallPrompt));
}

if (typeof window !== 'undefined') {
  syncFromWindow();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    window.__sahmaInstallPrompt = event as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event(PROMPT_EVENT));
  });

  window.addEventListener(PROMPT_EVENT, syncFromWindow);

  window.addEventListener('appinstalled', () => {
    window.__sahmaInstallPrompt = null;
    canInstallApp.set(false);
    appInstalled.set(true);
  });

  const media = window.matchMedia('(display-mode: standalone)');
  const onDisplayChange = () => {
    if (media.matches) appInstalled.set(true);
  };
  media.addEventListener('change', onDisplayChange);
}

export async function promptInstallApp(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (typeof window === 'undefined') return 'unavailable';
  const promptEvent = window.__sahmaInstallPrompt;
  if (!promptEvent) return 'unavailable';

  await promptEvent.prompt();
  const { outcome } = await promptEvent.userChoice;
  window.__sahmaInstallPrompt = null;
  window.dispatchEvent(new Event(PROMPT_EVENT));

  if (outcome === 'accepted') appInstalled.set(true);
  return outcome;
}
