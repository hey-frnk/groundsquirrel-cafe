import { notFound } from "next/navigation";
import JournalArticle from "@/components/JournalArticle";
import { getGermanJournalSlugs, getJournalPost } from "@/lib/content";
import { journalPath, languageAlternates } from "@/lib/journalPaths";

/**
 * The German version of a journal post, at /de/journal/<slug>/. Only posts with
 * a file in content/journal-de/ get one; the rest exist in English only.
 */
export function generateStaticParams() {
  return getGermanJournalSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!getGermanJournalSlugs().includes(slug)) return {};
  const post = await getJournalPost(slug);
  const title = post.german?.title || post.title;
  const description = post.german?.excerpt || post.excerpt;
  return {
    title,
    description,
    alternates: {
      canonical: journalPath(slug, "de"),
      languages: languageAlternates(slug),
    },
    openGraph: {
      type: "article",
      locale: "de_CH",
      alternateLocale: ["en_US"],
      url: journalPath(slug, "de"),
      title,
      description,
      publishedTime: post.date,
      authors: [post.author],
      images: [post.cover],
    },
  };
}

export default async function GermanJournalPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!getGermanJournalSlugs().includes(slug)) notFound();
  return <JournalArticle post={await getJournalPost(slug)} lang="de" />;
}
