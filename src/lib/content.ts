import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { remark } from "remark";
import html from "remark-html";
import { imageSize, type ImageDimensions } from "./imageSize";
import type { ShopProduct, ShopReview, ShopVariant } from "./shop";

export type { ShopProduct, ShopVariant } from "./shop";

const CONTENT_DIR = path.join(process.cwd(), "content");

function readDir(dir: string): string[] {
  const full = path.join(CONTENT_DIR, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full).filter((f) => f.endsWith(".md"));
}

function readEntry<T extends object>(
  dir: string,
  filename: string
): { slug: string; data: T; content: string } {
  const full = path.join(CONTENT_DIR, dir, filename);
  const raw = fs.readFileSync(full, "utf8");
  const { data, content } = matter(raw);
  return { slug: filename.replace(/\.md$/, ""), data: data as T, content };
}

/** One photo from the markdown, with the italic line that captions it. */
interface Photo {
  img: string;
  caption?: string;
  /** Set when the photo is meant to sit in the text, with words beside it. */
  float?: "left" | "right";
}

/** A paragraph holding nothing but photos and their captions. */
const PHOTO_PARAGRAPH = /^(?:\s|<img[^>]*>|<em>[^<]*<\/em>|<br\s*\/?>)+$/;

/** A photo is portrait when it is clearly taller than it is wide. */
function isPortrait(img: string): boolean {
  const size = measureImage(/src="([^"]*)"/.exec(img)?.[1]?.split("#")[0]);
  return !!size && size.height > size.width * 1.05;
}

/**
 * `![alt](/photo.webp#left)` asks for the photo to be set into the text with the
 * words running beside it, the way the Squarespace posts did with a half-width
 * image block. The marker rides along in the `src` because that survives both
 * the CMS and any markdown editor; browsers ignore the fragment on an image.
 */
function floatOf(img: string): Photo["float"] {
  const src = /src="([^"]*)"/.exec(img)?.[1] ?? "";
  if (src.endsWith("#left")) return "left";
  if (src.endsWith("#right")) return "right";
  return undefined;
}

/**
 * Reads a paragraph of photos onto the end of `photos`. An `<em>` captions the
 * photo before it — that is how a caption is written in these posts — and may
 * arrive in a paragraph of its own, which is why the list is carried in rather
 * than started fresh each time.
 */
function appendPhotos(inner: string, photos: Photo[]): void {
  for (const m of inner.matchAll(/<img[^>]*>|<em>([^<]*)<\/em>/g)) {
    const last = photos[photos.length - 1];
    if (m[0].startsWith("<img")) photos.push({ img: m[0], float: floatOf(m[0]) });
    else if (last && last.caption === undefined) last.caption = m[1];
  }
}

/** Whether this paragraph's italic line is a caption for the photo before it. */
function isLooseCaption(inner: string, photos: Photo[]): boolean {
  const last = photos[photos.length - 1];
  return !inner.includes("<img") && !!last && last.caption === undefined;
}

/**
 * Lays out a run of photos.
 *
 * Two or more uncaptioned photos in a row become a grid, mirroring the
 * Squarespace "gallery" blocks these posts were migrated from. Beyond that, two
 * portrait photos next to each other are set side by side: a tall photo alone
 * fills the column and pushes the story off the screen, so a run of them turns
 * the post into a slideshow. As a pair they take about the space of one
 * landscape photo, captions and all, and the reading keeps its flow.
 */
function layOutPhotos(photos: Photo[]): string {
  const grid = (cells: string[], cols: number, extra = "") =>
    `<div class="img-gallery${extra}" style="--gallery-cols:${cols}">${cells.join("")}</div>`;
  const figure = (p: Photo, className = "") =>
    `<figure${className ? ` class="${className}"` : ""}>${p.img}` +
    `${p.caption ? `<figcaption>${p.caption}</figcaption>` : ""}</figure>`;

  const parts: string[] = [];
  let i = 0;
  while (i < photos.length) {
    // A photo set into the text belongs to the words that follow it, so it is
    // never gathered into a grid or paired with its neighbour. It also needs
    // text to wrap around: with another photo right behind it there is nothing
    // to flow beside, and it goes back to being an ordinary photo.
    if (photos[i].float && i === photos.length - 1) {
      parts.push(figure(photos[i], `img-float is-${photos[i].float}`));
      i++;
      continue;
    }

    let plain = i;
    while (plain < photos.length && photos[plain].caption === undefined && !photos[plain].float)
      plain++;
    if (plain - i >= 2) {
      const run = photos.slice(i, plain);
      parts.push(grid(run.map((p) => p.img), run.length >= 3 ? 3 : 2));
      i = plain;
      continue;
    }

    // A longer run of portraits is set in rows of three, which keeps a gallery
    // compact. Only a run of exactly four goes in two pairs, since three and one
    // would leave the last photo standing alone at full width.
    let portraits = i;
    while (portraits < photos.length && !photos[portraits].float && isPortrait(photos[portraits].img))
      portraits++;
    if (portraits - i >= 3 && portraits - i !== 4) {
      parts.push(grid(photos.slice(i, i + 3).map((p) => figure(p)), 3, " is-pair"));
      i += 3;
      continue;
    }

    const [first, second] = [photos[i], photos[i + 1]];
    if (second && !second.float && isPortrait(first.img) && isPortrait(second.img)) {
      parts.push(grid([figure(first), figure(second)], 2, " is-pair"));
      i += 2;
      continue;
    }

    parts.push(`<p class="img-single">${first.img}</p>`);
    if (first.caption) parts.push(`<p><em>${first.caption}</em></p>`);
    i++;
  }
  return parts.join("");
}

/**
 * Re-lays every stretch of photos in a rendered post. Photos reach us in two
 * shapes — one paragraph per photo, or several sharing a paragraph when the
 * markdown had no blank line between them — and both are read into the same
 * list first, so the layout does not depend on how the lines happened to be
 * typed. An italic line that is not a caption (a sign-off, say) ends the
 * stretch and is left exactly where it was.
 */
function wrapImageGalleries(htmlStr: string): string {
  const paragraphs = [...htmlStr.matchAll(/<p>([\s\S]*?)<\/p>/g)];

  const out: string[] = [];
  let cursor = 0;
  for (let i = 0; i < paragraphs.length; i++) {
    const first = paragraphs[i];
    if (!PHOTO_PARAGRAPH.test(first[1]) || !first[1].trimStart().startsWith("<img")) continue;

    const photos: Photo[] = [];
    appendPhotos(first[1], photos);

    // Take in every photo paragraph that follows with only whitespace between.
    let last = first;
    while (i + 1 < paragraphs.length) {
      const next = paragraphs[i + 1];
      const between = htmlStr.slice(last.index + last[0].length, next.index);
      const inner = next[1];
      const continues =
        !between.trim() &&
        PHOTO_PARAGRAPH.test(inner) &&
        (inner.includes("<img") || isLooseCaption(inner, photos));
      if (!continues) break;
      appendPhotos(inner, photos);
      last = next;
      i++;
    }

    out.push(htmlStr.slice(cursor, first.index));
    out.push(layOutPhotos(photos));
    cursor = last.index + last[0].length;
  }
  out.push(htmlStr.slice(cursor));
  return out.join("");
}

/**
 * Takes the float back off a photo that has nothing to wrap around it.
 *
 * A float only earns its place when text runs down its side. If the next thing
 * in the post is a heading, another photo, or the end of the article, the photo
 * would sit half-width in an empty row instead — so it goes back to being an
 * ordinary photo. Blocks that clear the float (headings, galleries, quotes) end
 * the search; lists and paragraphs count toward it.
 */
function dropOrphanFloats(htmlStr: string): string {
  // How much text it takes to fill the space beside a photo. In the column the
  // posts are set in, a floated photo is about 352px wide and the text beside it
  // runs at roughly 50 characters per 30px line — so a photo needs about as many
  // characters as it is pixels tall to be covered. Six tenths of that is enough:
  // a little air under a photo is normal, a photo hanging beside nothing is not.
  const FLOAT_WIDTH = 352;
  const enoughFor = (img: string) => {
    const size = measureImage(/src="([^"]*)"/.exec(img)?.[1]?.split("#")[0]);
    const height = size ? (FLOAT_WIDTH * size.height) / size.width : FLOAT_WIDTH;
    return Math.max(200, Math.round(height * 0.6));
  };
  const FLOAT = /<figure class="img-float is-(left|right)">(<img[^>]*>)(?:<figcaption>([^<]*)<\/figcaption>)?<\/figure>/g;

  return htmlStr.replace(FLOAT, (whole, _side, img: string, caption: string | undefined, at: number) => {
    const enough = enoughFor(img);
    let rest = htmlStr.slice(at + whole.length);
    let beside = 0;
    for (;;) {
      const block = /^\s*<(p|ul|ol)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/.exec(rest);
      // A heading, a gallery, another photo — anything else clears the float.
      if (!block) break;
      const [matched, , inner] = block;
      // A caption paragraph belongs to a photo, not to the reading.
      const isCaption = /^<em>[^<]*<\/em>$/.test(inner.trim());
      if (!isCaption) beside += inner.replace(/<[^>]*>/g, "").length;
      if (beside >= enough) return whole;
      rest = rest.slice(matched.length);
    }
    if (beside >= enough) return whole;
    return `<p class="img-single">${img}</p>${caption ? `<p><em>${caption}</em></p>` : ""}`;
  });
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Turns `[map:<my-maps-id>|Caption]` on its own line into a Google My Maps
 * embed that is *not* loaded yet: only a placeholder with a button. The iframe
 * is inserted by `MapEmbeds` once the reader asks for it, so nothing is
 * requested from Google — and no cookie of theirs can be set — unless the
 * reader chooses to load the map. That is what keeps this site free of a
 * consent banner; see the "Interactive maps" section of the privacy policy.
 */
function renderMapEmbeds(htmlStr: string): string {
  return htmlStr.replace(
    /<p>\[map:([A-Za-z0-9_-]+)(?:\|([^\]]*))?\]<\/p>/g,
    (_m, mid: string, caption = "") => {
      const label = escapeHtml(caption.trim() || "Interactive map");
      return (
        `<figure class="map-embed" data-map-embed="${escapeHtml(mid)}">` +
        `<div class="map-embed-frame" data-map-frame>` +
        `<div class="map-embed-consent">` +
        `<p class="map-embed-title">${label}</p>` +
        `<p class="map-embed-note">This map is hosted by Google. Loading it sends your IP address to Google and may allow Google to set cookies on your device. Nothing is sent until you click.</p>` +
        `<button type="button" data-map-load data-map-title="${label}">Load the interactive map</button>` +
        `<p class="map-embed-note"><a href="https://www.google.com/maps/d/u/0/embed?mid=${escapeHtml(mid)}&amp;ehbc=2E312F" target="_blank" rel="noopener noreferrer">Open the map at Google instead</a> · <a href="/datenschutz/">Privacy policy</a></p>` +
        `</div></div></figure>`
      );
    }
  );
}

/**
 * Turns `[button:<url>|Label]` on its own line into one of the site's pill
 * buttons. Raw HTML in a post is dropped by remark, and the CMS markdown editor
 * would mangle it anyway — so a call to action that has to look like a button
 * rather than a line of text gets the same square-bracket shorthand the maps
 * use. An external link opens in a new tab and carries `rel="noopener"`, the
 * way every other outbound link on the site does.
 */
function renderButtons(htmlStr: string): string {
  return htmlStr.replace(
    /<p>\[button:([^|\]]+)(?:\|([^\]]*))?\]<\/p>/g,
    (_m, url: string, label = "") => {
      // remark has already escaped both (`&` in a query string arrives as
      // `&#x26;`), so they are decoded before being escaped once for the tag.
      const href = decodeEntities(url.trim());
      const external = /^https?:\/\//.test(href);
      const text = escapeHtml(decodeEntities(label.trim()) || href);
      return (
        `<p class="btn-row"><a class="btn btn-primary" href="${escapeHtml(href)}"` +
        `${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${text}</a></p>`
      );
    }
  );
}

/**
 * The hues a donut's slices take, in this order and never cycled. Checked as a
 * categorical palette against the chart panel (`#f3ebd9`), the pair where the
 * ring closes included: every neighbor stays apart for color-blind readers
 * too. Ochre and teal sit a little under 3:1 against the panel, which is why
 * every slice is also named, with its amount, in the legend beside the ring.
 */
const CHART_COLORS = ["#3f78b5", "#c2577f", "#c98a12", "#0f9e86", "#7a62c4", "#a5532c"];

/** "CHF 10'285.85" or "CHF 10,285.85" as a number. */
const chartAmount = (s: string) => Number(s.replace(/[^\d.]/g, ""));

/** A sum written the way the post writes its amounts: same prefix, same separator. */
function formatAmount(n: number, like: string): string {
  const prefix = /^[^\d]*/.exec(like)?.[0] ?? "";
  const separator = /\d(['\u2019,])\d{3}/.exec(like)?.[1] ?? "";
  const [whole, fraction] = n.toFixed(2).split(".");
  return `${prefix}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, separator)}.${fraction}`;
}

/**
 * Turns `[chart:donut|Title|Total label]` or `[chart:bars|Title]`, a list of
 * `- Label: amount` lines and `[/chart]` into a chart, in the manner of the
 * figures on the tour page. A bar can carry a note under its label, written
 * `- Label | Note: amount`: the models a budget line is made of, say.
 *
 * A cost write-up is a list of numbers, and a list of numbers is hard to weigh
 * against itself: a ring shows where the money went at a glance, bars show how
 * the parts of one budget compare. The amounts stay in the markdown as written,
 * so the post reads correctly in the CMS, and the chart is drawn here as plain
 * SVG and HTML: finished without JavaScript. PostCharts only adds the motion
 * and the hover read-out on top.
 */
function renderCharts(htmlStr: string, lang: "en" | "de"): string {
  return htmlStr.replace(
    /<p>\[chart:(donut|bars)\|([^|\]]*)(?:\|([^\]]*))?\]<\/p>\s*<ul>([\s\S]*?)<\/ul>\s*<p>\[\/chart\]<\/p>/g,
    (_m, kind: string, title: string, totalLabel = "", list: string) => {
      const items = [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, li]) => {
        const text = decodeEntities(li.replace(/<[^>]*>/g, "")).trim();
        const at = text.lastIndexOf(":");
        const shown = text.slice(at + 1).trim();
        const [label, note = ""] = text.slice(0, at).split("|").map((part) => part.trim());
        return { label, note, shown, value: chartAmount(shown) };
      });
      if (items.length === 0) return "";
      const heading = `<figcaption class="post-chart-title">${escapeHtml(decodeEntities(title.trim()))}</figcaption>`;

      if (kind === "bars") {
        const max = Math.max(...items.map((i) => i.value));
        return (
          `<figure class="post-chart is-bars" data-chart>${heading}<ul class="post-bars">` +
          items
            .map(
              (item, i) =>
                `<li><span class="post-bar-label">${escapeHtml(item.label)}` +
                (item.note ? `<span class="post-bar-note">${escapeHtml(item.note)}</span>` : "") +
                `</span>` +
                `<span class="post-bar-track"><span class="post-bar-fill" style="--w:${((item.value / max) * 100).toFixed(1)}%;--i:${i}"></span></span>` +
                `<span class="post-bar-value">${escapeHtml(item.shown)}</span></li>`
            )
            .join("") +
          `</ul></figure>`
        );
      }

      // A ring of radius 48 in a 120 box; each slice stops one unit short of
      // the next, which draws as a 2px gap of panel between neighbors.
      const total = items.reduce((sum, i) => sum + i.value, 0);
      const ring = 2 * Math.PI * 48;
      const totalShown = formatAmount(total, items[0].shown);
      const percent = (v: number) => `${Math.round((v / total) * 100)}${lang === "de" ? "\u00a0%" : "%"}`;
      let start = 0;
      const slices = items.map((item, i) => {
        const length = (item.value / total) * ring;
        const slice =
          `<circle class="post-donut-slice" data-slice="${i}" cx="60" cy="60" r="48" ` +
          `stroke="${CHART_COLORS[i % CHART_COLORS.length]}" stroke-dashoffset="${(-start).toFixed(2)}" ` +
          `style="--len:${Math.max(length - 1, 0.5).toFixed(2)};--i:${i}"><title>${escapeHtml(`${item.label}: ${item.shown}`)}</title></circle>`;
        start += length;
        return slice;
      });
      const legend = items
        .map(
          (item, i) =>
            `<li data-slice="${i}" tabindex="0" data-label="${escapeHtml(item.label)}" data-shown="${escapeHtml(item.shown)}">` +
            `<span class="post-legend-swatch" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span>` +
            `<span class="post-legend-label">${escapeHtml(item.label)}</span>` +
            `<span class="post-legend-value">${escapeHtml(item.shown)}</span>` +
            `<span class="post-legend-share">${percent(item.value)}</span></li>`
        )
        .join("");
      const label = escapeHtml(decodeEntities(totalLabel.trim()) || "Total");
      return (
        `<figure class="post-chart is-donut" data-chart>${heading}<div class="post-chart-body">` +
        `<div class="post-donut"><svg viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(-90 60 60)">` +
        slices.join("") +
        `</g></svg><p class="post-donut-center"><span class="post-donut-value" data-count data-total="${escapeHtml(totalShown)}">${escapeHtml(totalShown)}</span>` +
        `<span class="post-donut-label" data-total-label="${label}">${label}</span></p></div>` +
        `<ul class="post-legend">${legend}</ul></div></figure>`
      );
    }
  );
}

/**
 * Turns `[tip:<url>|Eyebrow|Text|Link label]` on its own line into a quiet
 * aside pointing at something useful off-site — a timetable, a tool, a map.
 *
 * A recommendation like this has to be findable without interrupting the
 * story, so it is deliberately not a button: a slim rose rule down the side, a
 * typewriter label above it, one sentence, and a single arrow link. A reader
 * following the post reads past it; a reader who came for the practicalities
 * spots it while scanning. Everything but the URL is optional.
 */
function renderTips(htmlStr: string): string {
  return htmlStr.replace(
    /<p>\[tip:([^|\]]+)(?:\|([^|\]]*))?(?:\|([^|\]]*))?(?:\|([^|\]]*))?\]<\/p>/g,
    (_m, url: string, eyebrow = "", body = "", label = "") => {
      const href = decodeEntities(url.trim());
      const external = /^https?:\/\//.test(href);
      const title = escapeHtml(eyebrow.trim() || "Good to know");
      const text = escapeHtml(body.trim());
      const linkText = escapeHtml(label.trim() || href.replace(/^https?:\/\//, "").replace(/\/$/, ""));
      return (
        `<aside class="post-tip">` +
        `<p class="post-tip-title">${title}</p>` +
        (text ? `<p class="post-tip-text">${text}</p>` : "") +
        `<p class="post-tip-link"><a href="${escapeHtml(href)}"` +
        `${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>` +
        `${linkText}<span aria-hidden> \u2192</span></a></p>` +
        `</aside>`
      );
    }
  );
}

/**
 * Turns `[note|Eyebrow|Text]` on its own line into the same quiet aside as a
 * tip, only without a link: a fun fact or a bit of background that belongs to
 * the place the post is talking about, but not to the story of the trip.
 */
function renderNotes(htmlStr: string): string {
  return htmlStr.replace(
    /<p>\[note\|([^|\]]*)\|([^\]]*)\]<\/p>/g,
    (_m, eyebrow: string, body: string) =>
      `<aside class="post-tip">` +
      `<p class="post-tip-title">${escapeHtml(eyebrow.trim() || "Good to know")}</p>` +
      `<p class="post-tip-text">${escapeHtml(body.trim())}</p>` +
      `</aside>`
  );
}

/**
 * Turns `[ad]` … `[/ad]` around a paragraph into the small print a commercial
 * link needs above it.
 *
 * It has to be there — an affiliate link is advertising and has to say so — but
 * it is not what anyone came to read, so it is set small and italic and gets
 * out of the way of the first paragraph. Markdown inside is processed as usual,
 * which is the reason this is a pair of markers rather than one directive: the
 * disclosure names the shop, and that name should be a link.
 */
function renderAdNotes(htmlStr: string): string {
  return htmlStr
    .replace(/<p>\[ad\]<\/p>/g, `<div class="post-ad-note">`)
    .replace(/<p>\[\/ad\]<\/p>/g, `</div>`);
}

/**
 * Turns `[adbox|Label]` … `[/adbox]` into a boxed advertisement.
 *
 * The `[ad]` disclosure says up front that a post carries affiliate links. A
 * passage that actually sells something needs more than that: set in the
 * running text it reads like the rest of the story, so it is lifted out into a
 * framed box with its label on top ("Werbung", "Advertisement"). Markdown
 * inside is processed as usual, so a photo, a link and a button all fit.
 */
function renderAdBoxes(htmlStr: string): string {
  return htmlStr
    .replace(/<p>\[adbox(?:\|([^\]]*))?\]<\/p>/g, (_m, label = "") => {
      const text = escapeHtml(label.trim() || "Werbung");
      return `<aside class="post-ad-box" aria-label="${text}"><p class="post-ad-box-label">${text}</p>`;
    })
    .replace(/<p>\[\/adbox\]<\/p>/g, `</aside>`);
}

/**
 * Turns `[small]` … `[/small]` into the same small print, for notes that belong
 * under something rather than in the reading: a footnote to a list, or where a
 * conversion rate came from.
 */
function renderSmallPrint(htmlStr: string): string {
  return htmlStr
    .replace(/<p>\[small\]<\/p>/g, `<div class="post-small-print">`)
    .replace(/<p>\[\/small\]<\/p>/g, `</div>`);
}

/**
 * Turns `[highlight]` … `[/highlight]` into a line set off in the accent
 * colour, for the one sentence a page most wants remembered — on the shop, that
 * ten percent goes to wildlife conservation.
 */
function renderHighlights(htmlStr: string): string {
  return htmlStr
    .replace(/<p>\[highlight\]<\/p>/g, `<div class="post-highlight">`)
    .replace(/<p>\[\/highlight\]<\/p>/g, `</div>`);
}

/**
 * Turns `[gallery]` … `[/gallery]` around a run of uncaptioned photos into a
 * compact contact sheet: up to six small photos to a row instead of three.
 *
 * Some photos are there for the mood of a place rather than to be looked at one
 * by one — a street, a doorway, a coffee — and at the usual size a stack of them
 * pushes the story a long way down. Small, a reader takes them in at a glance
 * and opens the one they are curious about (see ImageZoom). The photos are
 * spread evenly over as few rows as fit, so eight become two rows of four rather
 * than six and a lonely two.
 */
function renderGalleryStrips(htmlStr: string): string {
  return htmlStr.replace(
    /<p>\[gallery\]<\/p>\s*<div class="img-gallery" style="--gallery-cols:\d+">([\s\S]*?)<\/div>\s*<p>\[\/gallery\]<\/p>/g,
    (_m, cells: string) => {
      const count = (cells.match(/<img/g) ?? []).length;
      const rows = Math.ceil(count / 6);
      const cols = Math.ceil(count / rows);
      // On a phone six across is too small to make anything out; three or two
      // across, whichever leaves the last row full.
      const phoneCols = cols % 3 === 0 ? 3 : 2;
      return (
        `<div class="img-gallery is-strip" style="--gallery-cols:${cols};--gallery-cols-phone:${phoneCols}">` +
        `${cells}</div>`
      );
    }
  );
}

/**
 * Turns `[post:<slug>]` on its own line into a preview of another journal post:
 * its cover, title and excerpt, linking through to it.
 *
 * A post that mentions an older one ("how we live without gas, we wrote about
 * here") reads better with the older post shown than with a bare link, because
 * a reader can see at a glance whether it is worth the detour. The title and
 * excerpt come from the post itself, so the card never goes stale — and in the
 * German version they come from the German translation when there is one. A
 * slug that matches no post is dropped rather than left as a broken card.
 */
function renderPostCards(htmlStr: string, lang: "en" | "de"): string {
  return htmlStr.replace(/<p>\[post:([a-z0-9-]+)\]<\/p>/g, (_m, slug: string) => {
    const file = path.join(CONTENT_DIR, "journal", `${slug}.md`);
    if (!fs.existsSync(file)) return "";
    const { data } = matter(fs.readFileSync(file, "utf8"));
    let { title, excerpt } = data as { title?: string; excerpt?: string };
    if (lang === "de" && fs.existsSync(germanPath(slug))) {
      const german = matter(fs.readFileSync(germanPath(slug), "utf8")).data;
      title = (german.title as string) ?? title;
      excerpt = (german.excerpt as string) ?? excerpt;
    }
    const eyebrow = lang === "de" ? "Aus dem Journal" : "From the journal";
    const more = lang === "de" ? "Zum Beitrag" : "Read the post";
    return (
      `<a class="post-card" href="/journal/${slug}/">` +
      (data.cover ? `<img class="post-card-cover" src="${escapeHtml(data.cover)}" alt="" loading="lazy">` : "") +
      `<span class="post-card-body">` +
      `<span class="post-card-eyebrow">${eyebrow}</span>` +
      `<span class="post-card-title">${escapeHtml(title ?? slug)}</span>` +
      (excerpt ? `<span class="post-card-excerpt">${escapeHtml(excerpt)}</span>` : "") +
      `<span class="post-card-more">${more}<span aria-hidden> \u2192</span></span>` +
      `</span></a>`
    );
  });
}

/**
 * Undoes the character references remark writes, so a heading's anchor is built
 * from the text a reader would say out loud rather than from `&#x27;`.
 */
const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/**
 * The anchor a heading is linked by. Accents are folded rather than dropped, so
 * a German heading still reads as itself in the address bar
 * ("langlebigkeit-der-filter") — these links are shared, and a row of stripped
 * consonants would say nothing about where it leads.
 */
function headingSlug(text: string): string {
  return decodeEntities(text)
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Gives every heading in a post an id, and turns `[toc|Label]` on its own line
 * into a table of contents of the sections below it.
 *
 * A build write-up or a packing list is read out of order as often as it is
 * read through, so the long posts get a way in. Only the h2s are listed: the
 * h3s under them are parts on a list and questions in an FAQ, and naming all of
 * them would make the contents longer than the section it introduces.
 *
 * `idPrefix` keeps the two language versions of a post apart. Both are in the
 * page at once — one of them hidden — so without it a heading that happens to
 * be spelled the same in both would leave two elements fighting over one
 * anchor, and the link would land in whichever came first.
 */
function renderContents(htmlStr: string, idPrefix: string): string {
  const headings: { level: number; id: string; label: string }[] = [];
  const used = new Set<string>();

  const withIds = htmlStr.replace(
    /<h([234])>([\s\S]*?)<\/h\1>/g,
    (_m, level: string, inner: string) => {
      const label = inner.replace(/<[^>]*>/g, "").trim();
      const base = idPrefix + (headingSlug(label) || "section");
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      headings.push({ level: Number(level), id, label });
      return `<h${level} id="${id}">${inner}</h${level}>`;
    }
  );

  return withIds.replace(/<p>\[toc(?:\|([^\]]*))?\]<\/p>/g, (_m, caption = "") => {
    const items = headings.filter((h) => h.level === 2);
    // Nothing to show a way into — a post with one section, or none.
    if (items.length < 2) return "";
    const label = caption.trim() || "On this page";
    return (
      `<nav class="post-toc" aria-label="${escapeHtml(label)}">` +
      `<p class="post-toc-title">${escapeHtml(label)}</p><ol>` +
      items.map((h) => `<li><a href="#${h.id}">${h.label}</a></li>`).join("") +
      `</ol></nav>`
    );
  });
}

export async function markdownToHtml(
  markdown: string,
  idPrefix = "",
  lang: "en" | "de" = "en"
): Promise<string> {
  const processed = await remark().use(html).process(markdown);
  const rendered = renderHighlights(renderSmallPrint(
    renderAdBoxes(
      renderAdNotes(
        renderNotes(
          renderTips(
            renderButtons(
              renderContents(
                renderMapEmbeds(dropOrphanFloats(wrapImageGalleries(renderCharts(processed.toString(), lang)))),
                idPrefix
              )
            )
          )
        )
      )
    )
  ));
  const withCards = renderPostCards(renderGalleryStrips(rendered), lang);
  return lazyLoadImages(lang === "de" ? linkGermanVersions(withCards) : withCards);
}

/**
 * Lets the browser fetch a post's photos as the reader scrolls toward them
 * instead of all at once: a long post carries a hundred photos, and without
 * this every one of them was downloaded before the page settled.
 *
 * The first photo stays eager, since it is often in view right away and the
 * page should not wait for a scroll to show it. Every photo also gets its
 * intrinsic width and height where the file can be measured, so the browser
 * reserves the space up front and the text does not jump as photos land.
 */
function lazyLoadImages(htmlStr: string): string {
  let first = true;
  return htmlStr.replace(/<img\b([^>]*?)\s*\/?>/g, (tag, attrs: string) => {
    const isFirst = first;
    first = false;
    let extra = "";
    if (!/\sloading=/.test(attrs) && !isFirst) extra += ' loading="lazy"';
    if (!/\sdecoding=/.test(attrs)) extra += ' decoding="async"';
    if (!/\swidth=/.test(attrs)) {
      const src = /\ssrc="([^"#?]+)/.exec(attrs)?.[1];
      const size = measureImage(src);
      if (size) extra += ` width="${size.width}" height="${size.height}"`;
    }
    return extra ? `<img${attrs}${extra}>` : tag;
  });
}

/**
 * In a German post, a link to another post that also exists in German goes to
 * that German version, so a reader is not dropped back into English halfway
 * through. Post cards are included: they are plain links by this point.
 */
function linkGermanVersions(htmlStr: string): string {
  return htmlStr.replace(
    /href="\/journal\/([a-z0-9-]+)\/?((?:#[^"]*)?)"/g,
    (match, slug: string, hash: string) =>
      fs.existsSync(germanPath(slug)) ? `href="/de/journal/${slug}/${hash}"` : match
  );
}

/**
 * Categories and tags are typed by hand in the CMS, and the same label came out
 * of Squarespace in several spellings ("Big Five", "big five"). Lower-casing and
 * de-duplicating them here means one label is one filter, everywhere.
 */
function normalizeLabels(labels: unknown): string[] {
  if (!Array.isArray(labels)) return [];
  const seen = new Set<string>();
  return labels
    .map((l) => (typeof l === "string" ? l.trim().toLowerCase() : ""))
    .filter((l) => l && !seen.has(l) && seen.add(l));
}

export interface JournalPost {
  slug: string;
  title: string;
  date: string;
  author: string;
  excerpt: string;
  cover: string;
  /** Broad section the post belongs to ("travel", "thoughts", …). */
  categories: string[];
  tags: string[];
  /** True when a `<slug>.de.md` translation sits next to the post. */
  hasGerman?: boolean;
  /** Intrinsic size of `cover`, when it could be read — see `measureCover`. */
  coverWidth?: number;
  coverHeight?: number;
}

/**
 * The journal pinboard places covers in masonry columns at their own aspect
 * ratio, so it needs the intrinsic size up front to reserve the space; without
 * it the columns reshuffle as each photo lands.
 */
function measureCover(cover?: string): ImageDimensions | undefined {
  if (!cover?.startsWith("/")) return undefined;
  return imageSize(path.join(process.cwd(), "public", cover));
}

/**
 * A German version of a post lives in `content/journal-de/` under the very same
 * slug, and holds only a title, an excerpt and the translated body — date,
 * cover, categories and tags stay with the English post and are never repeated.
 * Its own folder (rather than a `.de.md` beside the post) keeps it out of the
 * journal listing and gives the CMS a collection of its own. A post with no such
 * file is simply English only; there is no half-translated state to handle.
 */
function germanPath(slug: string) {
  return path.join(CONTENT_DIR, "journal-de", `${slug}.md`);
}

export interface GermanVersion {
  title: string;
  excerpt?: string;
  contentHtml: string;
}

async function readGermanVersion(slug: string): Promise<GermanVersion | undefined> {
  const full = germanPath(slug);
  if (!fs.existsSync(full)) return undefined;
  const { data, content } = matter(fs.readFileSync(full, "utf8"));
  return {
    title: (data.title as string) ?? "",
    excerpt: data.excerpt as string | undefined,
    contentHtml: await markdownToHtml(content, "de-", "de"),
  };
}

export function getAllJournalPosts(): JournalPost[] {
  return readDir("journal")
    .map((filename) => {
      const { slug, data } = readEntry<JournalPost>("journal", filename);
      const size = measureCover(data.cover);
      return {
        ...data,
        slug,
        categories: normalizeLabels(data.categories),
        tags: normalizeLabels(data.tags),
        hasGerman: fs.existsSync(germanPath(slug)),
        coverWidth: size?.width,
        coverHeight: size?.height,
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Slugs of the posts that have a German version at /de/journal/<slug>/. */
export function getGermanJournalSlugs(): string[] {
  return readDir("journal-de")
    .map((f) => f.replace(/\.md$/, ""))
    .filter((slug) => fs.existsSync(path.join(CONTENT_DIR, "journal", `${slug}.md`)));
}

/** The title of a post's German version, if it has one. */
export function getGermanJournalTitle(slug: string): string | undefined {
  const full = germanPath(slug);
  if (!fs.existsSync(full)) return undefined;
  return matter(fs.readFileSync(full, "utf8")).data.title as string | undefined;
}

export interface Vlog {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  url: string;
  image: string;
}

/** The newest YouTube vlogs, newest first, as scripts/sync-vlogs.mjs left them. */
export function getVlogs(): Vlog[] {
  const raw = fs.readFileSync(path.join(CONTENT_DIR, "vlogs.json"), "utf8");
  return (JSON.parse(raw) as Pick<Vlog, "id" | "title" | "date">[]).map((vlog) => ({
    ...vlog,
    // "The title | Vanlife Griechenland": what follows the bar is for search.
    title: vlog.title.split(" | ")[0],
    url: `https://www.youtube.com/watch?v=${vlog.id}`,
    image: `/images/vlogs/${vlog.id}.webp`,
  }));
}

export async function getJournalPost(slug: string) {
  const { data, content } = readEntry<JournalPost>("journal", `${slug}.md`);
  const contentHtml = await markdownToHtml(content);
  return {
    ...data,
    slug,
    categories: normalizeLabels(data.categories),
    tags: normalizeLabels(data.tags),
    contentHtml,
    german: await readGermanVersion(slug),
  };
}

/**
 * Every category in use, in the order the journal wants to offer them. Derived
 * from the posts, so a category the CMS offers (vanlife, say) joins the filter
 * row by itself the moment the first post is filed under it — and leaves again
 * when the last one goes.
 */
export function getJournalCategories(): string[] {
  const counts = new Map<string, number>();
  for (const post of getAllJournalPosts()) {
    for (const category of post.categories) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
  }
  // Busiest first, so "travel" leads and a one-off category doesn't open the row.
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([category]) => category);
}

/** The person behind a post, as the crew page already describes them. */
export interface JournalAuthor {
  /** The name as the posts spell it — "Frank", "Evelyne". */
  author: string;
  /** Their entry on the crew page, for the link to the longer story. */
  slug: string;
  name: string;
  role: string;
  photo: string;
  /** The opening sentence of their crew entry, enough to say who they are. */
  excerpt: string;
}

/**
 * Pairs the author of a post with their crew entry. Posts carry a first name
 * and the crew a full one, so the first name is what matches; an author with no
 * crew entry simply has no card, and the post still reads fine without one.
 */
export function getJournalAuthor(author: string): JournalAuthor | undefined {
  const wanted = author.trim().toLowerCase();
  for (const filename of readDir("crew")) {
    const { slug, data, content } = readEntry<CrewMember>("crew", filename);
    if (!data.name?.toLowerCase().startsWith(wanted)) continue;
    const [opening] = content.trim().split(/(?<=\.)\s/);
    return {
      author: author.trim(),
      slug,
      name: data.name,
      role: data.role,
      photo: data.photo,
      excerpt: opening,
    };
  }
  return undefined;
}

export interface CrewMember {
  slug: string;
  name: string;
  role: string;
  photo: string;
  photos?: string[];
  order: number;
  spiritAnimal?: string;
  inspiredBy?: string;
  fieldOfWork?: string[];
  qualifications?: string[];
}

// The CMS list widget can store each entry either as a plain string or as
// { image: "..." } depending on how it's configured — accept both.
function normalizePhotos(photos: unknown): string[] | undefined {
  if (!Array.isArray(photos)) return undefined;
  return photos
    .map((p) => (typeof p === "string" ? p : (p as { image?: string })?.image))
    .filter((p): p is string => Boolean(p));
}

export async function getAllCrewMembers(): Promise<(CrewMember & { contentHtml: string })[]> {
  const entries = readDir("crew").map((filename) => {
    const { slug, data, content } = readEntry<CrewMember>("crew", filename);
    return { ...data, slug, content, photos: normalizePhotos(data.photos) };
  });
  entries.sort((a, b) => a.order - b.order);
  return Promise.all(
    entries.map(async (e) => ({
      ...e,
      contentHtml: await markdownToHtml(e.content),
    }))
  );
}

function normalizeVariants(variants: unknown): ShopVariant[] {
  if (!Array.isArray(variants)) return [];
  return variants
    .filter((v): v is ShopVariant => Boolean(v) && typeof (v as ShopVariant).label === "string")
    .map((v) => ({
      ...v,
      price: Number(v.price) || 0,
      images: normalizePhotos(v.images),
      story: normalizePhotos(v.story),
    }));
}

/** Alt text from `{ image, alt }` entries, keyed by image path. */
function collectAlts(...lists: unknown[]): Record<string, string> {
  const alts: Record<string, string> = {};
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      const { image, alt } = (entry ?? {}) as { image?: string; alt?: string };
      if (image && alt) alts[image] = alt;
    }
  }
  return alts;
}

/**
 * YAML reads an unquoted 2026-10-24 as a Date, the CMS writes it unquoted, and
 * a Date cannot cross into the client components. Everything leaves here as a
 * plain YYYY-MM-DD string and a numeric rating.
 */
function normalizeReviews(reviews: unknown): ShopReview[] {
  if (!Array.isArray(reviews)) return [];
  return reviews
    .filter(Boolean)
    .map((r) => {
      const date = r.date instanceof Date ? r.date.toISOString().slice(0, 10) : String(r.date ?? "");
      return { ...r, date, rating: Number(r.rating) } as ShopReview;
    });
}

function readShopProduct(filename: string) {
  const { slug, data, content } = readEntry<ShopProduct>("shop", filename);
  return {
    ...data,
    slug,
    body: content.trim(),
    gallery: normalizePhotos(data.gallery),
    story: normalizePhotos(data.story),
    imageAlt: collectAlts(
      data.gallery,
      data.story,
      ...(Array.isArray(data.variants) ? data.variants.map((v) => v?.story) : [])
    ),
    variants: normalizeVariants(data.variants),
    reviews: normalizeReviews(data.reviews),
  };
}

export function getAllShopProducts(): (ShopProduct & { body: string })[] {
  return readDir("shop")
    .map(readShopProduct)
    .sort((a, b) => a.order - b.order);
}

export async function getShopProduct(slug: string) {
  const product = readShopProduct(`${slug}.md`);
  return { ...product, bodyHtml: await markdownToHtml(product.body) };
}

export interface TourPhoto {
  image: string;
  caption?: string;
  width?: number;
  height?: number;
}

/** Intrinsic size of a public-folder image, for layouts that must not crop. */
export function measureImage(image?: string): ImageDimensions | undefined {
  if (!image?.startsWith("/")) return undefined;
  return imageSize(path.join(process.cwd(), "public", image));
}

export interface TourStop {
  slug: string;
  country: string;
  place?: string;
  tagline?: string;
  treat?: string;
  photo: string;
  photos?: TourPhoto[];
  order: number;
}

// Photos are entered in the CMS as a list of { image, caption } objects, but an
// older/simpler entry may still be a plain image path — accept both, and drop
// entries without an image so a half-filled CMS row can't break the page.
function normalizeTourPhotos(photos: unknown): TourPhoto[] {
  if (!Array.isArray(photos)) return [];
  return photos
    .map((p) => (typeof p === "string" ? { image: p } : (p as TourPhoto)))
    .filter((p): p is TourPhoto => Boolean(p?.image))
    .map((p) => ({ ...p, ...measureImage(p.image) }));
}

export function getAllTourStops(): (TourStop & { description: string })[] {
  return readDir("tour-stops")
    .map((filename) => {
      const { slug, data, content } = readEntry<TourStop>("tour-stops", filename);
      return {
        ...data,
        slug,
        photos: normalizeTourPhotos(data.photos),
        description: content.trim(),
      };
    })
    .sort((a, b) => a.order - b.order);
}

export interface CollabPhoto {
  image: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface Collab {
  slug: string;
  partner: string;
  title: string;
  format?: string;
  year?: string;
  image: string;
  imageAlt?: string;
  photos?: CollabPhoto[];
  link?: string;
  /** The reel the collaboration was published as, on Instagram. */
  reel?: string;
  order: number;
}

/**
 * The lead photo and the extra ones are laid out as a single justified row, so
 * they are merged into one list here and each measured. The row scales every
 * photo to a common height from its own aspect ratio, which means none of them
 * has to be cropped to fit — but it can only do that if the intrinsic sizes are
 * known before the browser has the files.
 */
function collabGallery(data: Collab): CollabPhoto[] {
  const extras = normalizeTourPhotos(data.photos);
  return [{ image: data.image, caption: data.imageAlt }, ...extras]
    .filter((photo) => Boolean(photo.image))
    .map((photo) => {
      return { ...photo, ...measureImage(photo.image) };
    });
}

export function getAllCollabs(): (Collab & { description: string; gallery: CollabPhoto[] })[] {
  return readDir("collabs")
    .map((filename) => {
      const { slug, data, content } = readEntry<Collab>("collabs", filename);
      return { ...data, slug, gallery: collabGallery(data), description: content.trim() };
    })
    .sort((a, b) => a.order - b.order);
}

export interface StudioItem {
  slug: string;
  title: string;
  image: string;
  order: number;
  link?: string;
  edukiLink?: string;
}

export interface StudioPortfolioItem extends StudioItem {
  description: string;
  /** Intrinsic size, so the masonry can reserve each frame before it loads. */
  width?: number;
  height?: number;
}

export function getStudioPortfolio(): StudioPortfolioItem[] {
  return readDir("studio-portfolio")
    .map((filename) => {
      const { slug, data, content } = readEntry<StudioItem>("studio-portfolio", filename);
      const size = data.image?.startsWith("/")
        ? imageSize(path.join(process.cwd(), "public", data.image))
        : undefined;
      return {
        ...data,
        slug,
        description: content.trim(),
        width: size?.width,
        height: size?.height,
      };
    })
    .sort((a, b) => a.order - b.order);
}

export interface StudioProjectLink {
  label: string;
  url: string;
}

export interface StudioProjectPlate {
  image: string;
  caption?: string;
}

/** One row of the "Angaben" panel, e.g. Verlag / St. Benno Verlag. */
export interface StudioProjectDetail {
  label: string;
  value: string;
}

export interface StudioProject extends StudioItem {
  /** One-line note under the title, e.g. "Veröffentlichung: September 2026". */
  status?: string;
  subtitle?: string;
  /** Small label on the carousel card, e.g. "Buch". */
  kind?: string;
  /** Card text on the carousel — the longer story lives in the body. */
  teaser?: string;
  /** Where the piece can be bought or borrowed, shown under the buttons. */
  availability?: string;
  /** Language of the body text, when it isn't the site's English. */
  lang?: string;
  /** Short selling points, set above the body text. */
  highlights: string[];
  /** Publisher's data — ISBN, format, pages — as a labeled panel. */
  details: StudioProjectDetail[];
  /**
   * The masthead names Evelyne as the illustrator by default. Projects that
   * spell their credits out themselves (in `details`) set this, so the line
   * isn't said twice.
   */
  hideCredit?: boolean;
  links: StudioProjectLink[];
  /** Photos of the finished piece, in a carousel under the cover. */
  photos: StudioProjectPlate[];
  gallery: StudioProjectPlate[];
  /** Stands in while the illustration series for a project is still coming. */
  galleryNote?: string;
  infoNote?: string;
  description: string;
}

// Both lists come from the CMS, where a half-filled row is normal while a
// project is still being written — drop anything without its essential field
// rather than rendering an empty button or a broken frame.
function normalizeProjectLinks(links: unknown): StudioProjectLink[] {
  if (!Array.isArray(links)) return [];
  return links.filter(
    (l): l is StudioProjectLink => Boolean((l as StudioProjectLink)?.label && (l as StudioProjectLink)?.url)
  );
}

function normalizeProjectGallery(plates: unknown): StudioProjectPlate[] {
  if (!Array.isArray(plates)) return [];
  return plates
    .map((p) => (typeof p === "string" ? { image: p } : (p as StudioProjectPlate)))
    .filter((p): p is StudioProjectPlate => Boolean(p?.image));
}

function normalizeProjectHighlights(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((i) => (typeof i === "string" ? i : (i as { text?: string })?.text))
    .filter((i): i is string => Boolean(i?.trim()));
}

function normalizeProjectDetails(rows: unknown): StudioProjectDetail[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter(
    (r): r is StudioProjectDetail =>
      Boolean((r as StudioProjectDetail)?.label && (r as StudioProjectDetail)?.value)
  );
}

function readStudioProject(filename: string): StudioProject {
  const { slug, data, content } = readEntry<StudioProject>("studio-projects", filename);
  return {
    ...data,
    slug,
    links: normalizeProjectLinks(data.links),
    photos: normalizeProjectGallery(data.photos),
    gallery: normalizeProjectGallery(data.gallery),
    highlights: normalizeProjectHighlights(data.highlights),
    details: normalizeProjectDetails(data.details),
    description: content.trim(),
  };
}

export function getStudioProjects(): StudioProject[] {
  return readDir("studio-projects")
    .map(readStudioProject)
    .sort((a, b) => a.order - b.order);
}

export async function getStudioProject(slug: string) {
  const project = readStudioProject(`${slug}.md`);
  return { ...project, descriptionHtml: await markdownToHtml(project.description) };
}

export function getStudioTeaching(): (StudioItem & { description: string })[] {
  return readDir("studio-teaching")
    .map((filename) => {
      const { slug, data, content } = readEntry<StudioItem>("studio-teaching", filename);
      return { ...data, slug, description: content.trim() };
    })
    .sort((a, b) => a.order - b.order);
}

export function getPage<T extends object>(name: string) {
  const { data, content } = readEntry<T>("pages", `${name}.md`);
  return { ...data, content: content.trim() };
}
