import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/**
 * Emitted as /robots.txt at build time.
 *
 * Everything is open except two routes that would only waste crawl budget or
 * put a receipt into the index. The `noindex` meta tags on those pages are the
 * real guard — a Disallow only stops the crawl, and a page that is never
 * crawled can still be indexed from an inbound link. Both together is the
 * belt-and-braces version.
 */
// `output: export` has no server to answer a request, so this metadata route
// has to declare that it is generated once at build time. Without it the build
// stops with "dynamic not configured on route".
export const dynamic = "force-static";

// /impressum/ and /datenschutz/ are deliberately NOT listed: Google has to
// crawl them to see their `noindex`. Only the contact image they share is
// blocked, so it cannot surface in image search.
const DISALLOW = ["/shop/thank-you/", "/admin/", "/images/legal/"];

/**
 * AI crawlers and assistants, kept out of /links/: it holds commission links
 * and discount codes meant for people coming from Instagram. The rest of the
 * site stays open to them (see llms.txt).
 *
 * Search engines are not told to stay away, for the reason above: they have to
 * read the page to see its `noindex`. AI crawlers have no such tag they all
 * honor, so for them the Disallow is the guard.
 */
const AI_AGENTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "meta-externalagent",
  "meta-externalfetcher",
  "Amazonbot",
  "Bytespider",
  "CCBot",
  "cohere-ai",
  "DuckAssistBot",
  "MistralAI-User",
  "YouBot",
  "Diffbot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // The page data Next.js writes beside /links/ as plain text. It repeats
        // the codes and, not being HTML, cannot carry a `noindex`.
        disallow: [...DISALLOW, "/links/*.txt"],
      },
      // A crawler follows only the group that names it, so the general rules
      // have to be repeated here.
      { userAgent: AI_AGENTS, allow: "/", disallow: [...DISALLOW, "/links"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
