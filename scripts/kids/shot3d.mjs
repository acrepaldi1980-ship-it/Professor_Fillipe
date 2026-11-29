import { chromium, BASE, signedInContext, ME } from "../../tests/e2e/_fake-session.mjs";
const ids = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await signedInContext(b, { width: 700, height: 820 });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200))); p.on("console", (m) => { if (m.type() === "error" && !/status of (401|404)|favicon|WebGL|GPU/.test(m.text())) errs.push(m.text().slice(0, 200)); });
await p.route("**/api/v1/**", (r) => r.fulfill({ json: new URL(r.request().url()).pathname.endsWith("/api/v1/me") ? ME : {} }));
for (const id of ids) {
  await p.goto(`${BASE}/visuais/modelo3d?id=${id}`, { waitUntil: "networkidle" }); await p.waitForTimeout(2500);
  await p.screenshot({ path: `/tmp/m3d-${id}.png` });
}
console.log("errors:", errs.length, errs.slice(0, 3).join(" | "));
await b.close();
