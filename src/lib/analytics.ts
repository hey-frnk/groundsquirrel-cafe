/**
 * Anonymous event counts in Simple Analytics, next to its page views. We send
 * only the name; the script adds the page and the same coarse data as a view.
 * Links on server-rendered pages use a data-simple-event attribute instead,
 * which the same script picks up (see app/links/page.tsx).
 * Adding an event? Keep /datenschutz/ in step, it lists them.
 */
export type SiteEvent =
  | "add_to_cart"
  | "checkout_started"
  | "checkout_failed"
  | "waitlist_joined"
  | "albfilter_banner_shown"
  | "albfilter_code_copied"
  | "albfilter_banner_click"
  | "albfilter_banner_closed";

declare global {
  interface Window {
    /** Set by the script in layout.tsx; missing with an ad blocker or Do Not Track. */
    sa_event?: (name: string) => void;
  }
}

export function trackEvent(name: SiteEvent) {
  try {
    window.sa_event?.(name);
  } catch {
    // Counting must never get in the way of the page.
  }
}
