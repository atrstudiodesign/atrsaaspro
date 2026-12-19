import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { identifyContact, normalizeMarketingPath, syncMarketingMeasurement, trackMarketing } from "../../src/lib/marketing-measurement.mjs";

const root = new URL("../../", import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), "utf8");
const pages = JSON.parse(read("src/marketing-pages.json"));
const origin = "https://saas.atrstudio.com.br";

test("each sitemap URL maps to unique public metadata and a server route; private routes are absent", () => {
  const routes = Object.keys(pages);
  const sitemap = [...read("public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.deepEqual(sitemap, routes.map(route => origin + route));
  for (const property of ["title", "description"]) {
    assert.equal(new Set(Object.values(pages).map(page => page[property])).size, routes.length);
  }
  const vercel = JSON.parse(read("vercel.json"));
  for (const path of ["/app", "/convite", "/login", "/registrar", "/esqueci-senha", "/redefinir-senha"]) {
    assert.ok(!routes.some(route => route.startsWith(path)));
    assert.ok(read("public/robots.txt").includes("Disallow: " + path));
    assert.ok(vercel.headers.some(rule => rule.source.startsWith(path) && rule.headers.some(header => header.value.startsWith("noindex"))));
  }
  assert.deepEqual(vercel.rewrites.slice(0, -1), routes.filter(path => path !== "/").map(path => ({source:path,destination:"/seo-shell"+path+".html"})));
  assert.equal(vercel.rewrites.at(-1).destination, "/seo-shell/fallback.html");
});

test("build artifacts have one canonical, matching JSON-LD, and a noindex fallback", () => {
  for (const [route, page] of Object.entries(pages)) {
    const html = read(route === "/" ? "build/index.html" : "build/seo-shell" + route + ".html");
    assert.ok(html.includes("<title>" + page.title.replace(/&/g, "&amp;") + "</title>"));
    assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1);
    assert.ok(html.includes('href="' + origin + route + '"'));
    assert.equal(JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]).url, origin + route);
  }
  const fallback = read("build/seo-shell/fallback.html");
  assert.match(fallback, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(fallback, /rel="canonical"|application\/ld\+json/);
});

test("contact events use channel enums only and refuse unauthorized paths and environments", () => {
  assert.equal(identifyContact("https://wa.me/5500?text=test"), "whatsapp");
  assert.equal(identifyContact("tel:+5500"), "phone");
  assert.equal(identifyContact("https://wa.me.example.com/"), null);
  assert.equal(identifyContact("http://wa.me/5500"), null);
  assert.equal(normalizeMarketingPath("/PLANOS/"), "/planos");
  const calls = [];
  const scripts = [];
  const win = { gtag:(...args)=>calls.push(args), location:{hostname:"preview.vercel.app", pathname:"/"}, document:{createElement:()=>({}),head:{appendChild:s=>scripts.push(s)}} };
  assert.equal(syncMarketingMeasurement(win, "/", "allow", pages), false);
  win.location.hostname = "saas.atrstudio.com.br";
  assert.equal(syncMarketingMeasurement(win, "/", null, pages), false);
  assert.equal(trackMarketing(win, "contact_click", "whatsapp", pages), false);
  assert.equal(scripts.length, 0);
  assert.equal(syncMarketingMeasurement(win, "/", "allow", pages), true);
  assert.equal(scripts.length, 1);
  assert.equal(trackMarketing(win, "contact_click", "whatsapp", pages), true);
  assert.equal(trackMarketing(win, "contact_click", "not-allowed@example.com", pages), false);
  assert.deepEqual(calls.at(-1), ["event", "contact_click", {contact_channel:"whatsapp",send_to:"G-L6F5BMPRNP",page_location:origin+"/",page_referrer:""}]);
  win.location.pathname = "/registrar";
  syncMarketingMeasurement(win, "/registrar", "allow", pages);
  assert.equal(trackMarketing(win, "sign_up", null, pages), true);
  assert.equal(scripts.length, 1);
  win.location.pathname = "/convite/sensitive";
  assert.equal(syncMarketingMeasurement(win, win.location.pathname, "allow", pages), false);
  assert.equal(trackMarketing(win, "page_view", null, pages), false);
  assert.doesNotMatch(JSON.stringify(calls), /sensitive|example\.com/);
});
