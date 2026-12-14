export type Lang = "en" | "de";

/** Where a post lives in each language. Both end in a slash, as the site serves them. */
export function journalPath(slug: string, lang: Lang) {
  return lang === "de" ? `/de/journal/${slug}/` : `/journal/${slug}/`;
}

/**
 * The hreflang pair for a post with a German version, so search engines show
 * the German page to German speakers and the English one to everybody else.
 * English is the `x-default`: every post exists in it.
 */
export function languageAlternates(slug: string) {
  return {
    en: journalPath(slug, "en"),
    de: journalPath(slug, "de"),
    "x-default": journalPath(slug, "en"),
  };
}
