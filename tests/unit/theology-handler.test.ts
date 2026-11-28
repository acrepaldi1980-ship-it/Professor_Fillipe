import { describe, expect, it } from "vitest";
import { theologyGet } from "@/lib/theology/handler";

const req = (path: string) => new Request(`http://localhost/api/v1/study/theology/${path}`);

describe("theology endpoints that need no login", () => {
  it("searches topics in the student's language", async () => {
    const res = await theologyGet(req("search?q=arrebat&lang=pt-BR"), ["search"]);
    const j = await res.json();
    expect(j.results[0].id).toBe("rapture");
    expect(j.results[0].name).toBe("Arrebatamento");
  });
  it("returns Italian names with lang=it", async () => {
    const j = await (await theologyGet(req("search?q=rapimento&lang=it"), ["search"])).json();
    expect(j.results[0].name).toBe("Rapimento");
  });
  it("lists topics for a verse and rejects a malformed reference", async () => {
    const ok = await (await theologyGet(req("verse/1TH.4.17?lang=en"), ["verse", "1TH.4.17"])).json();
    expect(ok.topics.some((t: { id: string }) => t.id === "rapture")).toBe(true);
    const bad = await theologyGet(req("verse/xx"), ["verse", "xx"]);
    expect(bad.status).toBe(400);
  });
});
