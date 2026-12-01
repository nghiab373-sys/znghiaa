import test from "node:test";
import assert from "node:assert/strict";
import { parseFeed, getNews, newsRoute, _clearCache } from "../news.js";

const RSS = (items) => `<?xml version="1.0"?><rss><channel>${items}</channel></rss>`;
const item = (t, l, d, desc = "") => `<item><title><![CDATA[${t}]]></title><link>${l}</link><pubDate>${d}</pubDate><description><![CDATA[<a href="${l}"><img src="https://img.example/a.jpg"></a>${desc}]]></description></item>`;
const now = new Date().toUTCString();
const old = new Date(Date.now() - 36e5).toUTCString();

function mockFetch(map) {
  return async (url) => {
    const v = map[url];
    if (v === undefined) return { ok: false, status: 404, text: async () => "" };
    if (v instanceof Error) throw v;
    return { ok: true, status: 200, text: async () => v };
  };
}

test("parseFeed đọc tiêu đề, ảnh, tóm tắt, bỏ link độc hại", () => {
  const xml = RSS(item("Bộ GD&amp;ĐT công bố lịch thi &quot;2027&quot;", "https://a.vn/1", now, "<b>Nội dung</b> ngắn") +
    item("Tin xấu", "javascript:alert(1)", now));
  const r = parseFeed(xml, { id: "x", name: "X", cat: "education" });
  assert.equal(r.length, 1);
  assert.equal(r[0].title, 'Bộ GD&ĐT công bố lịch thi "2027"');
  assert.equal(r[0].image, "https://img.example/a.jpg");
  assert.equal(r[0].summary, "Nội dung ngắn");
});

test("getNews gộp, bỏ trùng, sắp mới nhất, chịu lỗi từng nguồn", async () => {
  _clearCache();
  const f = mockFetch({
    "https://vnexpress.net/rss/giao-duc.rss": RSS(item("Bộ Giáo dục sửa quy chế thi", "https://vn/1", old) + item("Tuyển sinh lớp 10", "https://vn/2", now)),
    "https://tuoitre.vn/rss/giao-duc.rss": RSS(item("Tuyển sinh lớp 10", "https://tt/9", now)),
    "https://thanhnien.vn/rss/giao-duc.rss": new Error("timeout"),
    "https://vnexpress.net/rss/thoi-su.rss": RSS(item("Thời sự A", "https://vn/ts", old))
  });
  const all = await getNews({}, f);
  assert.equal(all.items.filter(i => i.title === "Tuyển sinh lớp 10").length, 1);
  assert.ok(all.items[0].publishedAt >= all.items.at(-1).publishedAt);
  assert.equal(all.sources.find(s => s.id === "thanhnien-gd").ok, false);
  assert.equal(all.sources.find(s => s.id === "vnexpress-gd").ok, true);
  const moet = await getNews({ cat: "moet" }, f);
  assert.deepEqual(moet.items.map(i => i.title), ["Bộ Giáo dục sửa quy chế thi"]);
  const news = await getNews({ cat: "news" }, f);
  assert.deepEqual(news.items.map(i => i.title), ["Thời sự A"]);
});

test("newsRoute trả JSON và bỏ qua cat không hợp lệ", async () => {
  _clearCache();
  let out;
  await newsRoute({ query: { cat: "<script>" } }, { json: d => (out = d), set() {}, status() { return this; } }, mockFetch({}));
  assert.ok(Array.isArray(out.items));
  assert.equal(out.sources.every(s => s.ok === false), true);
});
