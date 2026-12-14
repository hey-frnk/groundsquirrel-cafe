import Link from "next/link";
import { ChFlag, UsFlag } from "@/components/icons";
import { journalPath, type Lang } from "@/lib/journalPaths";

const LANGUAGES = [
  { code: "en" as const, label: "English", Icon: UsFlag },
  { code: "de" as const, label: "Deutsch", Icon: ChFlag },
];

/**
 * For a post that exists in both languages: two links, one to each version.
 * Each language has its own address (/journal/<slug>/ and /de/journal/<slug>/),
 * so search engines can index the German version as a German page and a link
 * shared in either language opens in that language. Nothing is remembered
 * between visits, which keeps the site's promise that the only thing it stores
 * in your browser is the cart.
 */
export default function LanguageSwitch({ slug, current }: { slug: string; current: Lang }) {
  return (
    <div className="mt-8 flex items-center justify-center gap-2">
      {LANGUAGES.map(({ code, label, Icon }) => (
        <Link
          key={code}
          href={journalPath(slug, code)}
          hrefLang={code}
          lang={code}
          aria-current={current === code ? "page" : undefined}
          className={[
            "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[0.65rem] uppercase tracking-[0.16em] transition-colors duration-200",
            current === code
              ? "border-ink/35 bg-ink/8 text-ink"
              : "border-ink/12 bg-ivory/25 text-graphite/65 hover:border-ink/25 hover:text-ink",
          ].join(" ")}
        >
          <Icon size={17} />
          {label}
        </Link>
      ))}
    </div>
  );
}
