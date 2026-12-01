// Gom tin tức từ RSS của các báo, lọc trùng, cache ngắn hạn.
// Không cần thư viện ngoài (dùng fetch có sẵn của Node >= 18).

const TTL_MS = (Number(process.env.NEWS_TTL_SECONDS) || 300) * 1000;
const TIMEOUT_MS = 8000;
const MAX_BYTES = 2 * 1024 * 1024;

// cat: education = giáo dục, news = thời sự quốc gia
export const FEEDS = [
  { id: "vnexpress-gd", name: "VnExpress", cat: "education", url: "https://vnexpress.net/rss/giao-duc.rss" },
  { id: "tuoitre-gd", name: "Tuổi Trẻ", cat: "education", url: "https://tuoitre.vn/rss/giao-duc.rss" },
  { id: "thanhnien-gd", name: "Thanh Niên", cat: "education", url: "https://thanhnien.vn/rss/giao-duc.rss" },
  { id: "dantri-gd", name: "Dân Trí", cat: "education", url: "https://dantri.com.vn/rss/giao-duc.rss" },
  { id: "vnexpress-ts", name: "VnExpress", cat: "news", url: "https://vnexpress.net/rss/thoi-su.rss" },
  { id: "tuoitre-ts", name: "Tuổi Trẻ", cat: "news", url: "https://tuoitre.vn/rss/thoi-su.rss" }
];
// Nếu có RSS chính thức của Bộ GD&ĐT, đặt biến môi trường MOET_RSS_URL
if (process.env.MOET_RSS_URL) {
  FEEDS.push({ id: "moet", name: "Bộ GD&ĐT", cat: "education", url: process.env.MOET_RSS_URL, official: true });
}
const MOET_RE = /bộ\s*(gd\s*&\s*đt|gd-đt|giáo dục)/i;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
function textOf(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m) return "";
  return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
}
function stripHtml(s) {
  return decode(decode(s).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}
function safeUrl(u) {
  try {
    const x = new URL(decode(u).trim());
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : "";
  } catch { return ""; }
}

export function parseFeed(xml, feed, now = Date.now()) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  const items = [];
  for (const b of blocks) {
    const title = stripHtml(textOf(b, "title"));
    let link = safeUrl(textOf(b, "link"));
    if (!link) { // Atom: <link href="..."/>
      const h = b.match(/<link[^>]*href=["']([^"']+)["']/i);
      if (h) link = safeUrl(h[1]);
    }
    if (!title || !link) continue;
    const rawDesc = textOf(b, "description") || textOf(b, "summary") || textOf(b, "content");
    let summary = stripHtml(rawDesc);
    if (summary.length > 220) summary = summary.slice(0, 217).trimEnd() + "…";
    let image = "";
    const enc = b.match(/<enclosure[^>]*url=["']([^"']+)["']/i) || b.match(/<media:content[^>]*url=["']([^"']+)["']/i);
    if (enc) image = safeUrl(enc[1]);
    if (!image) {
      const im = decode(rawDesc).match(/<img[^>]*src=["']([^"']+)["']/i);
      if (im) image = safeUrl(im[1]);
    }
    const dateStr = textOf(b, "pubDate") || textOf(b, "published") || textOf(b, "updated") || textOf(b, "dc:date");
    let ts = Date.parse(dateStr);
    if (!Number.isFinite(ts) || ts > now + 3600e3) ts = now;
    items.push({ id: feed.id + ":" + link, title, link, summary, image, source: feed.name, cat: feed.cat, publishedAt: new Date(ts).toISOString() });
  }
  return items;
}

const cache = new Map(); // feedId -> { at, items, ok }

async function loadFeed(feed, fetchFn) {
  const hit = cache.get(feed.id);
  if (hit && Date.now() - hit.at < TTL_MS) return hit;
  try {
    const r = await fetchFn(feed.url, {
      headers: { "User-Agent": "MyStudyNews/1.0 (+RSS reader)", Accept: "application/rss+xml, application/xml, text/xml" },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const xml = (await r.text()).slice(0, MAX_BYTES);
    const items = parseFeed(xml, feed);
    if (!items.length) throw new Error("Không đọc được tin");
    const entry = { at: Date.now(), items, ok: true };
    cache.set(feed.id, entry);
    return entry;
  } catch (e) {
    // giữ tin cũ nếu có để người dùng vẫn xem được
    const entry = { at: Date.now() - TTL_MS + 30000, items: hit?.items || [], ok: false, error: e.message };
    cache.set(feed.id, entry);
    return entry;
  }
}

export async function getNews({ cat = "all", limit = 30 } = {}, fetchFn = fetch) {
  const results = await Promise.all(FEEDS.map(async f => [f, await loadFeed(f, fetchFn)]));
  let items = results.flatMap(([, e]) => e.items);
  if (cat === "education") items = items.filter(i => i.cat === "education");
  else if (cat === "news") items = items.filter(i => i.cat === "news");
  else if (cat === "moet") items = items.filter(i => i.source === "Bộ GD&ĐT" || (i.cat === "education" && MOET_RE.test(i.title + " " + i.summary)));
  const seen = new Set();
  items = items.filter(i => {
    const key = i.link.replace(/[?#].*$/, "") + "|" + i.title.toLowerCase();
    const byTitle = i.title.toLowerCase();
    if (seen.has(key) || seen.has(byTitle)) return false;
    seen.add(key); seen.add(byTitle);
    return true;
  });
  items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  limit = Math.min(Math.max(parseInt(limit, 10) || 30, 1), 100);
  return {
    updatedAt: new Date().toISOString(),
    items: items.slice(0, limit),
    sources: results.map(([f, e]) => ({ id: f.id, name: f.name, ok: e.ok, ...(e.ok ? {} : { error: e.error }) }))
  };
}

export async function newsRoute(req, res, fetchFn = fetch) {
  try {
    const cats = ["all", "education", "moet", "news"];
    const cat = cats.includes(req.query?.cat) ? req.query.cat : "all";
    const data = await getNews({ cat, limit: req.query?.limit }, fetchFn);
    res.set?.("Cache-Control", "public, max-age=60");
    res.json(data);
  } catch {
    res.status(500).json({ error: "Không lấy được tin tức. Vui lòng thử lại sau." });
  }
}

export function _clearCache() { cache.clear(); }
