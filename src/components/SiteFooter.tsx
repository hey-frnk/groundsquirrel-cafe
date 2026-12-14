import Image from "next/image";
import Link from "next/link";
import { getPage } from "@/lib/content";
import { InstagramIcon, TiktokIcon, YoutubeIcon } from "@/components/icons";
import { googleLinks } from "@/lib/seo";
import SimpleAnalyticsBadge from "@/components/SimpleAnalyticsBadge";

interface Settings {
  contactEmail: string;
  instagramUrl: string;
  youtubeUrl: string;
  tiktokUrl: string;
}

function isPlaceholder(value: string) {
  return !value || value.includes("PLATZHALTER");
}

const EXPLORE = [
  { href: "/collabs", label: "Collabs" },
  { href: "/journal", label: "Journal" },
  { href: "/studio", label: "Studio" },
  { href: "/shop", label: "Shop" },
  { href: "/crew", label: "Crew" },
];

export default function SiteFooter() {
  const settings = getPage<Settings>("settings");

  const socials = [
    { url: settings.instagramUrl, label: "Instagram", Icon: InstagramIcon },
    { url: settings.youtubeUrl, label: "YouTube", Icon: YoutubeIcon },
    { url: settings.tiktokUrl, label: "TikTok", Icon: TiktokIcon },
  ].filter((s) => !isPlaceholder(s.url));
  const google = googleLinks();

  return (
    <footer className="mt-28 bg-ink text-cream/70 sm:mt-36">
      <div className="mx-auto max-w-7xl px-6 pt-20 pb-10 sm:px-10">
        <div className="grid gap-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr] lg:gap-10">
          {/* Who */}
          <div className="max-w-xs">
            <Link href="/" className="inline-flex items-center gap-3.5">
              <Image
                src="/images/brand/logo_notext.png"
                alt=""
                width={40}
                height={40}
                className="w-9 opacity-90"
              />
              <span className="text-[0.72rem] uppercase leading-tight tracking-[0.22em] text-cream">
                The Ground
                <br />
                Squirrel Café
              </span>
            </Link>
          </div>

          {/* Where to go */}
          <nav aria-label="Sections">
            <h2 className="eyebrow eyebrow-light">Explore</h2>
            <ul className="mt-6 space-y-3">
              {EXPLORE.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-cream/65 transition-colors hover:text-cream"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* The small print */}
          <nav aria-label="Legal">
            <h2 className="eyebrow eyebrow-light">Legal</h2>
            <ul className="mt-6 space-y-3">
              <li>
                <Link
                  href="/shipping-returns"
                  className="text-sm text-cream/65 transition-colors hover:text-cream"
                >
                  Shipping &amp; Returns
                </Link>
              </li>
              <li>
                <Link
                  href="/impressum"
                  rel="nofollow"
                  className="text-sm text-cream/65 transition-colors hover:text-cream"
                >
                  Impressum
                </Link>
              </li>
              <li>
                <Link
                  href="/datenschutz"
                  rel="nofollow"
                  className="text-sm text-cream/65 transition-colors hover:text-cream"
                >
                  Datenschutz
                </Link>
              </li>
            </ul>
          </nav>

          {/* How to reach us */}
          <div>
            <h2 className="eyebrow eyebrow-light">Get in touch</h2>
            <a
              href={`mailto:${settings.contactEmail}`}
              className="link-underline mt-6 inline-block text-sm text-cream"
            >
              {settings.contactEmail}
            </a>

            {google.profileUrl && (
              <a
                href={google.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 block text-sm text-cream/65 transition-colors hover:text-cream"
              >
                Our reviews on Google
              </a>
            )}

            {socials.length > 0 && (
              <div className="mt-7 flex items-center gap-3">
                {socials.map(({ url, label, Icon }) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-cream/20 text-cream/70 transition-colors hover:border-cream/60 hover:text-cream"
                  >
                    <Icon />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t border-cream/12 pt-8 text-[0.7rem] tracking-[0.1em] text-cream/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} The Ground Squirrel Café</p>
          <SimpleAnalyticsBadge />
          <p>
            with <span aria-hidden>🐿️</span>
            <span className="sr-only">love</span> by Evelyne and Frank
          </p>
        </div>
      </div>
    </footer>
  );
}
