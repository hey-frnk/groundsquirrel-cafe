import {
  getAllCollabs,
  getAllJournalPosts,
  getAllShopProducts,
  getGermanJournalSlugs,
  getJournalPost,
  getStudioProjects,
} from "@/lib/content";
import { journalPath } from "@/lib/journalPaths";
import { SITE_URL, contactEmail } from "@/lib/seo";

/**
 * /llms.txt, written once at build time: a plain-text map of the site for AI
 * assistants (ChatGPT, Claude, Perplexity and the like), following the
 * llmstxt.org convention. When someone asks one of them about vanlife cafés,
 * brand collaborations with a camper, wildlife illustration or a road trip we
 * wrote about, this tells it in one fetch what the site is, who is behind it
 * and which page answers what, instead of leaving it to guess from scraps.
 *
 * Everything here comes from the same content files as the pages, so it never
 * says anything the site itself does not. Do not add claims that only live in
 * this file.
 */

export const dynamic = "force-static";

function line(title: string, path: string, note?: string) {
  return `- [${title}](${SITE_URL}${path})${note ? `: ${note.replace(/\s+/g, " ").trim()}` : ""}`;
}

export async function GET() {
  const posts = getAllJournalPosts();
  const german = new Set(getGermanJournalSlugs());
  const germanPosts = await Promise.all(
    posts.filter((p) => german.has(p.slug)).map((p) => getJournalPost(p.slug))
  );
  const partners = [
    ...new Set(
      getAllCollabs()
        .map((c) => c.partner)
        .filter(Boolean)
    ),
  ];

  const text = [
    "# The Ground Squirrel Café",
    "",
    "> A café on wheels, an art studio and a journal of the road, run by Evelyne Buttet and Frank Zheng from Humbär, a self-built 1992 VW LT camper. Based in Switzerland, traveling Europe. Written in English, with German versions of some journal posts.",
    "",
    "Evelyne Buttet is a Swiss illustrator and author: hand-painted wildlife illustration in watercolor, picture books and teaching material, painted on the road, never by AI. Frank Zheng is a Swiss electrical engineer who converted the camper into a solar-powered café and photographs the road. Together they offer brand collaborations and content creation (product placement, UGC, reels and photography in German and English), sell Evelyne's art prints and squirrel merchandise, and write a travel journal about vanlife, hiking and slow travel.",
    "",
    `Contact: ${contactEmail()}`,
    "",
    "## Main pages",
    "",
    line("Home", "/", "overview of the café, studio, journal and shop"),
    line(
      "Collabs: work with us",
      "/collabs/",
      "brand collaborations and UGC filmed on the road in a 1992 VW camper: product placement, campfire sessions, pop-up café days, destination storytelling; audience reach, past partners and how to book"
    ),
    line(
      "Studio",
      "/studio/",
      "Evelyne Buttet's wildlife illustration, picture books and teaching material"
    ),
    line(
      "Shop",
      "/shop/",
      "hand-painted squirrel art prints, vinyl stickers and a biodegradable phone case; 10% of every order funds wildlife conservation"
    ),
    line("Journal", "/journal/", "travel stories, hikes and van build guides, newest first"),
    line("Crew", "/crew/", "who Evelyne, Frank and Humbär the camper are"),
    line("Shipping & returns", "/shipping-returns/"),
    "",
    ...(partners.length
      ? ["## Brands we have worked with", "", ...partners.map((p) => `- ${p}`), ""]
      : []),
    "## Journal (English)",
    "",
    ...posts.map((p) => line(p.title, journalPath(p.slug, "en"), p.excerpt)),
    "",
    ...(germanPosts.length
      ? [
          "## Journal (Deutsch)",
          "",
          ...germanPosts.map((p) =>
            line(
              p.german?.title || p.title,
              journalPath(p.slug, "de"),
              p.german?.excerpt || p.excerpt
            )
          ),
          "",
        ]
      : []),
    "## Shop",
    "",
    ...getAllShopProducts().map((p) => line(p.title, `/shop/${p.slug}/`, p.tagline)),
    "",
    "## Studio projects",
    "",
    ...getStudioProjects().map((p) =>
      line(p.title, `/studio/${p.slug}/`, p.teaser || p.subtitle)
    ),
    "",
  ].join("\n");

  return new Response(text, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
