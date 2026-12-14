import Link from "next/link";
import AuthorCard from "@/components/AuthorCard";
import ImageZoom from "@/components/ImageZoom";
import JsonLd from "@/components/JsonLd";
import LanguageSwitch from "@/components/LanguageSwitch";
import MapEmbeds from "@/components/MapEmbeds";
import PostCharts from "@/components/PostCharts";
import ShareRow from "@/components/ShareRow";
import { getJournalAuthor, getJournalPost } from "@/lib/content";
import { journalPath, type Lang } from "@/lib/journalPaths";
import { SITE_URL, organization } from "@/lib/seo";

type Post = Awaited<ReturnType<typeof getJournalPost>>;

const LABELS = {
  en: {
    dateLocale: "en-US",
    back: "Back to journal",
    writtenBy: "Written by",
    all: "All journal entries",
  },
  de: {
    dateLocale: "de-CH",
    back: "Zurück zum Journal",
    writtenBy: "Geschrieben von",
    all: "Alle Journal-Einträge",
  },
} as const;

/**
 * One journal post in one language. English lives at /journal/<slug>/, the
 * German version, where there is one, at /de/journal/<slug>/: two separate
 * pages, so each can be found and indexed in its own language. The filters
 * (author, category, tag) lead to the one journal index, which is English.
 */
export default function JournalArticle({ post, lang }: { post: Post; lang: Lang }) {
  const t = LABELS[lang];
  const german = lang === "de" ? post.german : undefined;
  const title = german?.title || post.title;
  const excerpt = german?.excerpt || post.excerpt;
  const contentHtml = german?.contentHtml ?? post.contentHtml;
  const url = `${SITE_URL}${journalPath(post.slug, lang)}`;
  const author = getJournalAuthor(post.author);

  return (
    <article lang={lang} className="mx-auto max-w-[52.5rem] px-6 pt-12 pb-20 sm:pt-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          "@id": `${url}#post`,
          mainEntityOfPage: url,
          url,
          headline: title,
          description: excerpt,
          inLanguage: lang,
          image: post.cover ? `${SITE_URL}${post.cover}` : undefined,
          datePublished: post.date,
          // Nothing on this site records an edit date, so the publication date
          // is the only honest answer to "when was this last touched".
          dateModified: post.date,
          keywords: post.tags?.length ? post.tags.join(", ") : undefined,
          author: { "@type": "Person", name: post.author },
          publisher: organization(),
          isPartOf: { "@id": `${SITE_URL}/#website` },
          // Ties the two language versions together as one work.
          ...(post.german
            ? lang === "de"
              ? { translationOfWork: { "@id": `${SITE_URL}${journalPath(post.slug, "en")}#post` } }
              : { workTranslation: { "@id": `${SITE_URL}${journalPath(post.slug, "de")}#post` } }
            : {}),
        }}
      />

      <Link href="/journal" className="link-arrow is-back">
        <span data-arrow aria-hidden>
          ←
        </span>
        {t.back}
      </Link>

      <header className="mt-12 border-b border-ink/10 pb-10 text-center sm:mt-16">
        <p className="eyebrow">
          {new Date(post.date).toLocaleDateString(t.dateLocale, {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </p>
        <h1 className="mx-auto mt-6 max-w-3xl text-balance text-3xl leading-[1.12] sm:text-5xl">
          {title}
        </h1>
        <p className="mt-6 text-[0.7rem] uppercase tracking-[0.2em] text-graphite/60">
          {t.writtenBy}{" "}
          <Link
            href={`/journal/?author=${encodeURIComponent(post.author)}`}
            className="transition-colors duration-200 hover:text-ink"
          >
            {post.author}
          </Link>
          {post.categories.map((category) => (
            <span key={category}>
              <span aria-hidden className="mx-2.5 text-graphite/30">
                /
              </span>
              <Link
                href={`/journal/?category=${encodeURIComponent(category)}`}
                className="transition-colors duration-200 hover:text-ink"
              >
                {category}
              </Link>
            </span>
          ))}
        </p>

        {post.german && <LanguageSwitch slug={post.slug} current={lang} />}
      </header>

      <div
        className="prose prose-lg mt-12 max-w-none"
        dangerouslySetInnerHTML={{ __html: contentHtml }}
      />
      {/* Wires the click-to-load buttons of any [map:…] embeds in the post. */}
      <MapEmbeds />
      {/* Grows the [chart:…] figures into view and wires their hover read-out. */}
      <PostCharts />
      {/* Makes every photo in the post open full size. */}
      <ImageZoom />

      {post.tags?.length > 0 && (
        <div className="mt-14 flex flex-wrap justify-center gap-2 border-t border-ink/10 pt-8">
          {/* Every tag leads to the journal filtered by it, the way the tags
              on the old Squarespace blog did. */}
          {post.tags.map((tag) => (
            <Link
              key={tag}
              href={`/journal/?tag=${encodeURIComponent(tag)}`}
              className="rounded-full border border-ink/12 bg-ivory/25 px-3.5 py-1.5 text-[0.65rem] uppercase tracking-[0.16em] text-graphite/75 transition-colors duration-200 hover:border-ink/30 hover:text-ink"
            >
              {tag}
            </Link>
          ))}
        </div>
      )}

      {author && <AuthorCard author={author} lang={lang} />}

      <ShareRow url={url} title={title} excerpt={excerpt} cover={post.cover} lang={lang} />

      <div className="mt-14 text-center">
        <Link href="/journal" className="link-arrow is-back">
          <span data-arrow aria-hidden className="inline-block rotate-180">
            →
          </span>
          {t.all}
        </Link>
      </div>
    </article>
  );
}
