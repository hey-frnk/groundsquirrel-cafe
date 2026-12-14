import { notFound } from "next/navigation";
import JournalArticle from "@/components/JournalArticle";
import { getAllJournalPosts, getJournalPost } from "@/lib/content";
import { journalPath, languageAlternates } from "@/lib/journalPaths";

export function generateStaticParams() {
  return getAllJournalPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getAllJournalPosts().find((p) => p.slug === slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.excerpt,
    alternates: {
      canonical: journalPath(slug, "en"),
      // Points search engines at the German version, which has its own address.
      languages: post.hasGerman ? languageAlternates(slug) : undefined,
    },
    // So a pinned or shared story carries its own cover photo and blurb.
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      publishedTime: post.date,
      authors: [post.author],
      images: [post.cover],
    },
  };
}

export default async function JournalPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!getAllJournalPosts().some((p) => p.slug === slug)) notFound();
  return <JournalArticle post={await getJournalPost(slug)} lang="en" />;
}
