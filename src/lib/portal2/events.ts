// Small window-event bus so any page can open the Portal 2.0 welcome flow,
// start the guided tour or open the help video.

export type WelcomeStart = 'intro' | 'quiz';

export const openPortal2Welcome = (start: WelcomeStart = 'intro') =>
  window.dispatchEvent(new CustomEvent('portal2:welcome', { detail: start }));

export const startPortal2Tour = () => window.dispatchEvent(new Event('portal2:tour'));

export const openPortal2Video = () => window.dispatchEvent(new Event('portal2:video'));

/** Asks the layout to open/close the mobile sidebar (used by the tour). */
export const setPortal2Sidebar = (open: boolean) =>
  window.dispatchEvent(new CustomEvent('portal2:sidebar', { detail: open }));

// "Saw the Portal 2.0 welcome" flag lives in ./storage.
export { fetchWelcomeSeen, storeWelcomeSeen } from './storage';
