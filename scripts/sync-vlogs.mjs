#!/usr/bin/env node
/**
 * Writes the newest YouTube vlogs to content/vlogs.json and their thumbnails to
 * public/images/vlogs/, for the /links page.
 *
 * The deploy workflow runs this before every build, the nightly one included,
 * so a new vlog shows up by the next morning without anyone touching the site.
 * The committed copy is the fallback: if YouTube does not answer, this exits
 * with an error before writing anything and the build uses what is there.
 *
 * The thumbnails are stored here rather than loaded from YouTube, so opening
 * the page sends nothing to Google (see the privacy policy).
 *
 *   node scripts/sync-vlogs.mjs
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const CHANNEL = "UCZmNt8XOi4xiuL-cXQkD5HA"; // youtube.com/@groundsquirrelcafe
const KEEP = 3;

// "UULF" + the channel id without its "UC" is YouTube's own playlist of the
// channel's full-length videos. The plain channel feed is mostly Shorts.
const FEED = `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${CHANNEL.slice(2)}`;

const root = path.join(import.meta.dirname, "..");
const imageDir = path.join(root, "public/images/vlogs");

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res;
}

const decode = (s) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&");

const xml = await (await get(FEED)).text();
const vlogs = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
  .map(([, entry]) => ({
    id: /<yt:videoId>([\w-]+)</.exec(entry)?.[1],
    title: decode(/<title>([^<]*)</.exec(entry)?.[1] ?? ""),
    date: /<published>(\d{4}-\d{2}-\d{2})/.exec(entry)?.[1],
  }))
  .filter((v) => v.id && v.title && v.date)
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, KEEP);
if (vlogs.length === 0) throw new Error("The feed lists no videos");

// Everything is fetched before anything is written, so a failure halfway
// through cannot leave a vlog without its picture.
const images = await Promise.all(
  vlogs.map(async ({ id }) => {
    // Older uploads have no large thumbnail; the medium one always exists.
    const res = await get(`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`).catch(() =>
      get(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`)
    );
    return sharp(Buffer.from(await res.arrayBuffer()))
      .resize({ width: 960, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
  })
);

fs.rmSync(imageDir, { recursive: true, force: true });
fs.mkdirSync(imageDir, { recursive: true });
vlogs.forEach(({ id }, i) => fs.writeFileSync(path.join(imageDir, `${id}.webp`), images[i]));
fs.writeFileSync(path.join(root, "content/vlogs.json"), JSON.stringify(vlogs, null, 2) + "\n");
console.log(vlogs.map((v) => `${v.date}  ${v.title}`).join("\n"));
