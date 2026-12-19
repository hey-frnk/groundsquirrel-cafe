"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics";
import { useCart } from "@/lib/cart";
import { formatPrice } from "@/lib/shop";
import { DEFAULT_COUNTRY, SHIP_TO_COUNTRIES } from "@/lib/countries";
import { shippingFor } from "@/lib/shipping";
import { SALE, salePrice } from "@/lib/sale";
import { useSaleActive } from "@/lib/useSale";
import PaymentMethods from "./PaymentMethods";
import Waitlist from "./Waitlist";

/**
 * Set NEXT_PUBLIC_CHECKOUT_URL to the deployed Cloudflare Worker to switch the
 * shop from "browsing" to "selling". Until then the cart works, but says so.
 */
const CHECKOUT_URL = process.env.NEXT_PUBLIC_CHECKOUT_URL;
const CONTACT_EMAIL = "hello@thegroundsquirrel.cafe";

/**
 * What the cart shows when checkout cannot start. `orderByEmail` is set when
 * the fault is ours (Worker or Stripe down), so the customer gets a way to
 * order anyway instead of a status code.
 */
type CheckoutError = { message: string; orderByEmail: boolean };

const CHECKOUT_DOWN: CheckoutError = {
  message:
    "Payment isn't working right now, sorry. Your cart is saved, so please try again later, or email us your order and we'll send you a payment link.",
  orderByEmail: true,
};

export default function CartDrawer() {
  const { lines, subtotal, isOpen, closeCart, setQuantity, removeLine } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CheckoutError | null>(null);
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const onSale = useSaleActive();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, closeCart]);

  async function checkout() {
    if (!CHECKOUT_URL) return;
    trackEvent("checkout_started");
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(CHECKOUT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Only identifiers and quantities travel to the server. Prices are
          // read from Stripe there, so a tampered cart cannot set its price.
          items: lines.map((l) => ({
            price: l.stripePriceId,
            quantity: l.quantity,
          })),
          // Decides the shipping zone; the Worker locks Stripe's address form
          // to this country so the rate and the address cannot disagree.
          country,
        }),
      });
      const body = await response.json().catch(() => null);
      if (response.ok && body?.url) {
        window.location.href = body.url;
        return;
      }
      // A 400 names something about this cart (a country we cannot ship to,
      // say) in words meant for the customer. Anything else is on our side.
      if (response.status === 400 && body?.error) {
        setError({ message: `${body.error}.`, orderByEmail: false });
      } else {
        trackEvent("checkout_failed");
        setError(CHECKOUT_DOWN);
      }
    } catch {
      trackEvent("checkout_failed");
      setError(CHECKOUT_DOWN);
    }
    setBusy(false);
  }

  // Prefilled so an order by email needs no retyping when checkout is down.
  const orderMailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
    "Order from the shop"
  )}&body=${encodeURIComponent(
    [
      "Hi, checkout didn't work for me. I'd like to order:",
      "",
      ...lines.map((l) => `${l.quantity} × ${l.productTitle}, ${l.variantLabel}`),
      "",
      `Delivering to: ${country}`,
    ].join("\n")
  )}`;

  // The Worker prices it again from the same table; this is the preview. Null
  // for a cart saved before lines carried their profile, which then says
  // "added at checkout" instead of guessing.
  const shipping = shippingFor(
    lines.map((l) => l.shippingProfile),
    country
  );
  const sentFromSeveral = new Set(lines.map((l) => l.shippingProfile)).size > 1;

  // Stripe applies the coupon to the items as a whole, not to shipping, and
  // lists it as one line under them; the cart does the same.
  const discount = onSale ? subtotal - salePrice(subtotal) : 0;

  const unpriced = lines.some((l) => !l.stripePriceId);
  const canCheckout = Boolean(CHECKOUT_URL) && !unpriced && lines.length > 0;

  return (
    <>
      <div
        onClick={closeCart}
        aria-hidden
        className={`fixed inset-0 z-[60] bg-ink/30 backdrop-blur-sm transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Your cart"
        aria-hidden={!isOpen}
        className={`fixed right-0 top-0 z-[61] flex h-full w-full max-w-sm flex-col border-l border-ink/10 bg-cream transition-transform duration-300 ease-out ${
          isOpen ? "translate-x-0 shadow-2xl" : "translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between border-b border-ink/10 px-6 py-5">
          <h2 className="eyebrow">Your cart</h2>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close cart"
            className="flex h-8 w-8 items-center justify-center text-graphite transition-colors hover:text-rose"
          >
            <svg aria-hidden width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.3">
              <path d="M2 2l12 12M14 2L2 14" />
            </svg>
          </button>
        </header>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-10 text-center">
            <span aria-hidden className="rule" />
            <p className="text-sm leading-relaxed text-graphite/80">
              Nothing here yet. The squirrels are waiting.
            </p>
          </div>
        ) : (
          <ul className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
            {lines.map((line) => (
              <li key={line.id} className="flex gap-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-ivory/25">
                  <Image
                    src={line.image}
                    alt=""
                    fill
                    sizes="80px"
                    className="object-contain p-1"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-display text-base leading-snug text-ink">{line.productTitle}</p>
                  <p className="mt-1 text-xs text-graphite/70">{line.variantLabel}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex items-center rounded-full border border-ink/20">
                      <button
                        type="button"
                        onClick={() => setQuantity(line.id, line.quantity - 1)}
                        aria-label={`Decrease quantity of ${line.variantLabel}`}
                        className="h-7 w-7 transition-colors hover:bg-ivory"
                      >
                        −
                      </button>
                      <span className="w-7 text-center text-sm tabular-nums">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity(line.id, line.quantity + 1)}
                        aria-label={`Increase quantity of ${line.variantLabel}`}
                        className="h-7 w-7 transition-colors hover:bg-ivory"
                      >
                        +
                      </button>
                    </div>
                    <span className="text-sm ml-auto">
                      {formatPrice(line.price * line.quantity)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeLine(line.id)}
                  aria-label={`Remove ${line.variantLabel}`}
                  className="self-start p-1 text-graphite/45 transition-colors hover:text-rose"
                >
                  <svg aria-hidden width="12" height="12" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.4">
                    <path d="M2 2l12 12M14 2L2 14" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}

        {lines.length > 0 && (
          <footer className="max-h-[75vh] space-y-4 overflow-y-auto border-t border-ink/10 px-6 py-5">
            <div>
              <label
                htmlFor="cart-country"
                className="mb-2 block text-[0.7rem] uppercase tracking-[0.14em] text-graphite/65"
              >
                Delivering to
              </label>
              <select
                id="cart-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full rounded-lg border border-ink/20 bg-paper px-3 py-2.5 text-sm focus:border-rose focus:outline-none"
              >
                {SHIP_TO_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
              <div className="mt-3">
                <Waitlist compact />
              </div>
            </div>

            <dl className="space-y-1.5 text-sm">
              <div className="flex items-baseline justify-between">
                <dt className="text-graphite/80">Subtotal</dt>
                <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex items-baseline justify-between text-rose">
                  <dt>
                    {SALE.name} {SALE.percentOff}% off
                  </dt>
                  <dd className="tabular-nums">−{formatPrice(discount)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between">
                <dt className="text-graphite/80">Shipping</dt>
                <dd className="tabular-nums">
                  {shipping ? formatPrice(shipping.amount) : "Added at checkout"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-ink/10 pt-2.5">
                <dt className="eyebrow">Total</dt>
                <dd className="font-display text-xl text-ink">
                  {formatPrice(subtotal - discount + (shipping?.amount ?? 0))}
                </dd>
              </div>
            </dl>
            <p className="-mt-2 text-xs leading-relaxed text-graphite/65">
              {sentFromSeveral
                ? "One shipping charge per order, at the highest rate among your items. Everything else ships with it for free. "
                : "One shipping charge per order, however many items you add. "}
              Prices in Swiss francs; at checkout you can pay in your own currency.{" "}
              <Link
                href="/shipping-returns#shipping"
                onClick={closeCart}
                className="text-ink underline decoration-ink/25 underline-offset-4 transition-colors hover:text-rose"
              >
                Shipping rates
              </Link>
            </p>

            {error && (
              <div role="alert" className="text-xs text-rose">
                <p>{error.message}</p>
                {error.orderByEmail && (
                  <a
                    href={orderMailto}
                    className="mt-1.5 inline-block text-ink underline decoration-ink/25 underline-offset-4 transition-colors hover:text-rose"
                  >
                    Email your order to {CONTACT_EMAIL}
                  </a>
                )}
              </div>
            )}

            {canCheckout ? (
              <button
                type="button"
                onClick={checkout}
                disabled={busy}
                className="btn btn-primary w-full disabled:opacity-60"
              >
                {busy ? "Taking you to checkout…" : "Checkout"}
              </button>
            ) : (
              <div className="rounded-xl border border-ink/10 bg-ivory/25 px-4 py-4 text-center">
                <p className="text-sm text-ink">Checkout opens soon</p>
                <p className="mt-1.5 text-xs text-graphite/70">
                  Your cart is saved. It will still be here.
                </p>
              </div>
            )}

            <div className="space-y-3 pt-1">
              <PaymentMethods className="justify-center" />
              <p className="text-center text-xs text-graphite/65">
                14-day returns, free replacement if damaged.{" "}
                <Link
                  href="/shipping-returns"
                  onClick={closeCart}
                  className="text-ink underline decoration-ink/25 underline-offset-4 transition-colors hover:text-rose"
                >
                  Details
                </Link>
              </p>
            </div>
          </footer>
        )}
      </aside>
    </>
  );
}
