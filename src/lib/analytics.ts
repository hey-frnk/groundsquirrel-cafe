/**
 * Anonymous event counts in Simple Analytics, next to its page views. We send
 * only the name; the script adds the page and the same coarse data as a view.
 * Adding an event here? Keep /datenschutz/ in step, it lists them.
 */
export type ShopEvent = "add_to_cart" | "checkout_started";

declare global {
  interface Window {
    /** Set by the script in layout.tsx; missing with an ad blocker or Do Not Track. */
    sa_event?: (name: string) => void;
  }
}

export function trackEvent(name: ShopEvent) {
  try {
    window.sa_event?.(name);
  } catch {
    // Counting must never get in the way of a sale.
  }
}
