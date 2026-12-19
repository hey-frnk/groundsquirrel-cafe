import Image from "next/image";
import Link from "next/link";
import { InstagramIcon, MailIcon, TiktokIcon, YoutubeIcon } from "@/components/icons";
import {
  getAllJournalPosts,
  getGermanJournalTitle,
  getPage,
  getVlogs,
} from "@/lib/content";
import { journalPath } from "@/lib/journalPaths";

/**
 * The page behind the link in the Instagram bio. In German, like the bio
 * itself, and laid out for a phone, because that is where it is opened.
 *
 * Only the greeting, the two fixed links and the discount codes are kept by
 * hand (content/pages/links.md). Vlogs and posts are the newest ones at
 * build time, so the page never has to be updated for them.
 */

interface LinksPage {
  title: string;
  subtitle: string;
  links: { label: string; url: string; image?: string }[];
  codes: { partner: string; discount: string; code?: string; url: string }[];
}

interface Settings {
  contactEmail: string;
  instagramUrl: string;
  youtubeUrl: string;
  tiktokUrl: string;
}

export const metadata = {
  title: "Links",
  alternates: { canonical: "/links/" },
  description: "Unsere neuesten Vlogs, Blogposts und Rabattcodes.",
  // For people coming from Instagram only: the commission links and codes must
  // not turn up in search results or AI answers. robots.ts keeps the AI
  // crawlers out; do not add this page to the sitemap or llms.txt.
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nosnippet: true,
    noimageindex: true,
  },
};

const CARD =
  "paper-card block overflow-hidden transition-transform duration-300 active:scale-[0.98] motion-reduce:transition-none";

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("de-CH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Duschbrocken 🫧" -> "code_click_duschbrocken", so new partners count by themselves. */
function codeEvent(partner: string) {
  return `code_click_${partner.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
}

/** A link that opens off-site in a new tab and on-site in place. */
function SmartLink({
  href,
  className,
  sponsored = false,
  event,
  children,
}: {
  href: string;
  className?: string;
  sponsored?: boolean;
  /** Counted on click by the Simple Analytics script. Off-site links only. */
  event?: string;
  children: React.ReactNode;
}) {
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel={sponsored ? "sponsored nofollow noopener noreferrer" : "noopener noreferrer"}
      className={className}
      data-simple-event={event}
    >
      {children}
    </a>
  );
}

function Section({
  title,
  more,
  children,
}: {
  title: string;
  more?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-2xl">{title}</h2>
        {more && (
          <SmartLink href={more.href} className="link-arrow shrink-0">
            {more.label}
            <span data-arrow aria-hidden>
              →
            </span>
          </SmartLink>
        )}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/** A small picture with a title beside it: the shape most links here take. */
function Row({
  href,
  image,
  title,
  note,
  wide = false,
  event,
}: {
  href: string;
  image: string;
  title: string;
  note?: string;
  wide?: boolean;
  event?: string;
}) {
  return (
    <SmartLink href={href} event={event} className={`${CARD} flex! items-center gap-4 p-2.5`}>
      <span
        className={`relative h-20 shrink-0 overflow-hidden rounded-lg bg-ivory/25 ${wide ? "w-32" : "w-20"}`}
      >
        <Image src={image} alt="" fill sizes="128px" className="object-cover" />
      </span>
      <span className="min-w-0 pr-2">
        <span className="line-clamp-3 text-[0.92rem] leading-snug text-ink">{title}</span>
        {note && <span className="mt-1 block text-xs text-graphite/80">{note}</span>}
      </span>
    </SmartLink>
  );
}

export default function LinksPage() {
  const page = getPage<LinksPage>("links");
  const settings = getPage<Settings>("settings");
  const [newestVlog, ...olderVlogs] = getVlogs();
  const posts = getAllJournalPosts().slice(0, 3);

  const socials = [
    { url: settings.instagramUrl, label: "Instagram", Icon: InstagramIcon },
    { url: settings.youtubeUrl, label: "YouTube", Icon: YoutubeIcon },
    { url: settings.tiktokUrl, label: "TikTok", Icon: TiktokIcon },
    { url: `mailto:${settings.contactEmail}`, label: "E-Mail", Icon: MailIcon },
  ];

  return (
    <div lang="de" className="mx-auto max-w-xl sm:px-6 sm:pt-10">
      <div className="relative aspect-[16/10] overflow-hidden sm:rounded-[var(--radius-panel)]">
        <Image
          src="/images/og-default.jpg"
          alt="Humbär, unser VW LT von 1992, auf einer Klippe über dem Meer, Evelyne und Frank davor"
          fill
          preload
          sizes="(min-width: 640px) 36rem, 100vw"
          className="object-cover"
        />
      </div>

      <div className="px-5 sm:px-0">
        <header className="text-center">
          <Image
            src="/images/brand/logo_badge_small.webp"
            alt=""
            width={320}
            height={323}
            className="relative mx-auto -mt-16 w-32"
          />
          <h1 className="mt-4 text-4xl">{page.title}</h1>
          <p className="mt-3 font-stamp text-ink">{page.subtitle}</p>
          <ul className="mt-5 flex justify-center gap-3">
            {socials.map(({ url, label, Icon }) => (
              <li key={label}>
                <a
                  href={url}
                  {...(url.startsWith("mailto:")
                    ? {}
                    : { target: "_blank", rel: "noopener noreferrer" })}
                  aria-label={label}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/20 text-ink transition-colors hover:border-rose hover:bg-rose"
                >
                  <Icon size={19} />
                </a>
              </li>
            ))}
          </ul>
        </header>

        <div className="mt-8 space-y-3">
          {page.links.map((link) =>
            link.image ? (
              <Row key={link.url} href={link.url} image={link.image} title={link.label} />
            ) : (
              <SmartLink
                key={link.url}
                href={link.url}
                className="block rounded-[var(--radius-tile)] bg-rose px-5 py-5 text-center text-ink transition-colors hover:bg-blush"
              >
                {link.label}
              </SmartLink>
            )
          )}
        </div>

        {newestVlog && (
          <Section title="neuester vlog" more={{ href: settings.youtubeUrl, label: "alle vlogs" }}>
            <SmartLink href={newestVlog.url} event="vlog_click" className={CARD}>
              <span className="relative block aspect-video bg-ivory/25">
                <Image
                  src={newestVlog.image}
                  alt=""
                  fill
                  sizes="(min-width: 640px) 36rem, 100vw"
                  className="object-cover"
                />
                <span
                  aria-hidden
                  className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-cream/90 text-ink"
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M6 3.5v13l11-6.5z" />
                  </svg>
                </span>
              </span>
              <span className="block px-4 py-4">
                <span className="block leading-snug text-ink">{newestVlog.title}</span>
                <span className="mt-1 block text-xs text-graphite/80">
                  {formatDate(newestVlog.date)}
                </span>
              </span>
            </SmartLink>
            {olderVlogs.map((vlog) => (
              <Row
                key={vlog.id}
                href={vlog.url}
                image={vlog.image}
                title={vlog.title}
                note={formatDate(vlog.date)}
                wide
                event="vlog_click"
              />
            ))}
          </Section>
        )}

        <Section title="codes für euch">
          {page.codes.map((item) => (
            <SmartLink
              key={item.url}
              href={item.url}
              sponsored
              event={codeEvent(item.partner)}
              className={`${CARD} flex! items-center gap-4 px-4 py-4`}
            >
              <span className="w-16 shrink-0 rounded-lg bg-blush py-2 text-center font-display text-xl text-ink">
                {item.discount}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-ink">{item.partner}</span>
                {item.code && (
                  <span className="block text-xs text-graphite">
                    Code: <span className="font-stamp text-ink">{item.code}</span>
                  </span>
                )}
              </span>
              <span aria-hidden className="text-ink">
                →
              </span>
            </SmartLink>
          ))}
          <p className="text-xs text-graphite">Werbung / Werbelinks</p>
        </Section>

        <Section title="neu im blog" more={{ href: "/journal/", label: "alle posts" }}>
          {posts.map((post) => {
            const german = getGermanJournalTitle(post.slug);
            return (
              <Row
                key={post.slug}
                href={journalPath(post.slug, german ? "de" : "en")}
                image={post.cover}
                title={german ?? post.title}
                note={formatDate(post.date)}
              />
            );
          })}
        </Section>
      </div>
    </div>
  );
}
