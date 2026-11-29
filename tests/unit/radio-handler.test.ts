import { beforeEach, describe, expect, it, vi } from "vitest";

const audio = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256));
const ep = { id: "11111111-1111-4111-8111-111111111111", user_id: "u1", day: "2026-12-01", minutes: 10, status: "ready", title: "O bom pastor", chapters: [{ kind: "opening", title: "Abertura", start_s: 0 }, { kind: "prayer", title: "Oração", start_s: 300 }], duration_s: 600, bytes: 1000, ready_at: "2026-12-01T07:00:00Z", script: [] };
vi.mock("../../lib/radio/store", () => ({
  radioConfigured: () => true,
  feedOwner: async (t: string) => (t === "good-token" ? "u1" : null),
  getPrefs: async () => ({ lang: "pt-BR" }),
  listEpisodes: async () => [ep],
  episodeById: async (id: string) => (id === ep.id ? ep : null),
  audioOf: async () => audio,
}));
vi.mock("../../lib/auth/server", () => ({ errorResponse: (e: { status?: number; message?: string }) => Response.json({ error: e.message }, { status: e.status ?? 500 }), HttpError: class extends Error { constructor(public status: number, m: string) { super(m); } }, requireUser: async () => ({ user: { id: "u1" } }) }));
import { radioGet } from "../../lib/radio/handler";

const req = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers });
beforeEach(() => vi.clearAllMocks());

describe("radio feed", () => {
  it("serves a private RSS with the episodes, chapters and no directory listing", async () => {
    const res = await radioGet(req("https://app.test/api/v1/study/radio/feed/good-token"), ["feed", "good-token"]);
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(res.headers.get("content-type")).toContain("rss+xml");
    expect(xml).toContain("<enclosure url=\"https://app.test/api/v1/study/radio/feed/good-token/" + ep.id + ".mp3\"");
    expect(xml).toContain("podcast:chapters");
    expect(xml).toContain("<itunes:block>Yes</itunes:block>");
    expect(xml).toContain("O bom pastor");
  });
  it("a revoked or wrong token gets nothing", async () => {
    expect((await radioGet(req("https://app.test/x"), ["feed", "bad"])).status).toBe(404);
  });
  it("serves the audio with Range support (seek and resume)", async () => {
    const url = `https://app.test/api/v1/study/radio/feed/good-token/${ep.id}.mp3`;
    const full = await radioGet(req(url), ["feed", "good-token", `${ep.id}.mp3`]);
    expect(full.status).toBe(200); expect(full.headers.get("accept-ranges")).toBe("bytes"); expect((await full.arrayBuffer()).byteLength).toBe(1000);
    const part = await radioGet(req(url, { range: "bytes=100-199" }), ["feed", "good-token", `${ep.id}.mp3`]);
    expect(part.status).toBe(206); expect(part.headers.get("content-range")).toBe("bytes 100-199/1000");
    expect(new Uint8Array(await part.arrayBuffer())[0]).toBe(100);
    const tail = await radioGet(req(url, { range: "bytes=-50" }), ["feed", "good-token", `${ep.id}.mp3`]);
    expect(tail.headers.get("content-range")).toBe("bytes 950-999/1000");
    expect((await radioGet(req(url, { range: "bytes=5000-" }), ["feed", "good-token", `${ep.id}.mp3`])).status).toBe(416);
  });
  it("serves the chapters file of Podcasting 2.0", async () => {
    const res = await radioGet(req("https://app.test/x"), ["feed", "good-token", `${ep.id}.json`]);
    const j = await res.json();
    expect(j.chapters).toEqual([{ startTime: 0, title: "Abertura" }, { startTime: 300, title: "Oração" }]);
  });
});
