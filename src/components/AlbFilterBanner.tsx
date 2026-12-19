"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/analytics";

/**
 * Machbarkeitsstudie: the discount code from the Alb Filter collaboration,
 * offered once, from the side.
 *
 * It is deliberately not a modal — nothing is covered, nothing has to be
 * dismissed before the page can be read. It slides in from the right a moment
 * after the page has settled, and once it has been closed (or the code copied)
 * it never comes back on this browser.
 *
 * Never in the shop: there it slid over the price and the "Add to cart"
 * button, and an ad for another store is the last thing a buyer should see.
 * Nor on /links, which lists the same code among its own links.
 */
const STORAGE_KEY = "gsc.albfilter-code.seen";
const CODE = "weltenhummler";
const SHOP_URL = "https://alb-filter.com";

/**
 * Black Friday: Alb Filter raised the code to 15% on all filters until the end
 * of 30 November 2026 (Swiss time), 5% after that. The sale has a key of its
 * own, so anyone who closed the banner before sees it once more for the sale.
 * Once the sale is over, the plain 5% banner and the old key come back by
 * themselves.
 */
const SALE_ENDS = Date.parse("2026-12-01T00:00:00+01:00");
const SALE_STORAGE_KEY = "gsc.albfilter-code.seen.black-friday-2026";

/** Long enough that it arrives after the page, short enough to still be seen. */
const DELAY_MS = 2600;

export default function AlbFilterBanner() {
  // Rendered only once the timer has fired, so the markup does not exist for
  // anyone who has seen it before.
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  // Coming back from the shop slides it in again; that is not a second showing.
  const counted = useRef(false);
  // Decided on the client, where the banner lives anyway; it is only rendered
  // after the timer, so there is no server markup to disagree with.
  const [onSale] = useState(() => Date.now() < SALE_ENDS);
  const storageKey = onSale ? SALE_STORAGE_KEY : STORAGE_KEY;
  const pathname = usePathname() ?? "";
  const suppressed = pathname.startsWith("/shop") || pathname.startsWith("/links");

  useEffect(() => {
    if (suppressed) return;

    // A browser with site data blocked throws on read; that is a reason to show
    // the banner, not to break the page.
    try {
      if (window.localStorage.getItem(storageKey)) return;
    } catch {
      /* no storage — treat it as a first visit */
    }

    // Mounted off-screen first and moved a tick later, so the browser has a
    // painted starting point to transition from. A timer rather than a frame
    // callback: in a background tab frames stop entirely, and the banner would
    // then be mounted but stuck off the edge of the page.
    let slide = 0;
    const appear = window.setTimeout(() => {
      setMounted(true);
      slide = window.setTimeout(() => {
        setShown(true);
        if (!counted.current) trackEvent("albfilter_banner_shown");
        counted.current = true;
      }, 40);
    }, DELAY_MS);

    return () => {
      window.clearTimeout(appear);
      window.clearTimeout(slide);
    };
  }, [suppressed, storageKey]);

  function dismiss() {
    setShown(false);
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      /* nothing to remember it with; it will show again next time */
    }
    // Unmounted only after the slide-out has finished.
    window.setTimeout(() => setMounted(false), 500);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(CODE);
      if (!copied) trackEvent("albfilter_code_copied");
      setCopied(true);
    } catch {
      // Clipboard denied or unavailable — the code is written out in full
      // right next to the button, so there is nothing to recover from.
    }
  }

  if (!mounted || suppressed) return null;

  return (
    <aside
      role="complementary"
      aria-label="Discount code for Alb Filter"
      className={`fixed bottom-5 right-0 z-40 w-[min(22rem,calc(100vw-1.5rem))] transition-transform duration-500 ease-out motion-reduce:transition-none sm:bottom-8 ${
        shown ? "translate-x-0" : "translate-x-[110%]"
      }`}
    >
      <div className="mr-3 rounded-l-lg rounded-r-lg border border-ink/10 bg-paper px-5 py-5 shadow-[0_18px_44px_-26px_rgba(74,66,53,0.9)] sm:mr-6">
        <button
          type="button"
          onClick={() => {
            trackEvent("albfilter_banner_closed");
            dismiss();
          }}
          aria-label="Close"
          className="float-right -mr-1 -mt-1 text-lg leading-none text-graphite/50 transition-colors hover:text-ink"
        >
          &times;
        </button>

        <p className="font-stamp text-[0.65rem] uppercase tracking-[0.18em] text-graphite/70">
          {onSale ? (
            <span className="text-ink">Black Friday · Limited time</span>
          ) : (
            "From our collaboration"
          )}
        </p>
        {onSale ? (
          <p className="mt-3 leading-relaxed text-graphite">
            The water our coffee is made of comes through an Alb Filter. With our code you get{" "}
            <span className="text-ink">15% off all filters</span> at alb-filter.com, only until
            November 30, 2026.
          </p>
        ) : (
          <p className="mt-3 leading-relaxed text-graphite">
            The water our coffee is made of comes through an Alb Filter. With our code you get{" "}
            <span className="text-ink">5% off</span> your order at alb-filter.com.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={copy}
            className="rounded-md border border-dashed border-ink/30 bg-blush/40 px-3 py-1.5 font-stamp text-[0.8rem] tracking-[0.08em] text-ink transition-colors hover:border-rose"
          >
            {CODE}
          </button>
          <span
            aria-live="polite"
            className="text-[0.7rem] uppercase tracking-[0.14em] text-graphite/60"
          >
            {copied ? "Copied" : "Tap to copy"}
          </span>
        </div>

        <a
          href={`${SHOP_URL}/weltenhummler`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            trackEvent("albfilter_banner_click");
            dismiss();
          }}
          className="link-arrow mt-5"
        >
          To the shop
          <span data-arrow aria-hidden>
            →
          </span>
        </a>
      </div>
    </aside>
  );
}
