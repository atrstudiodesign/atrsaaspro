const fs = require("node:fs");
const path = require("node:path");
const pages = require("../src/marketing-pages.json");

const origin = "https://saas.atrstudio.com.br";
const build = path.resolve(__dirname, "../build");
const output = path.join(build, "seo-shell");
const source = fs.readFileSync(path.join(build, "index.html"), "utf8");
const tag = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi;
const attr = value => value.replace(/[&<>"']/g, character => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[character]);
const removeMeta = (html, names) => html.replace(/<meta\b[^>]*>/gi, element =>
  names.some(name => element.includes('name="' + name + '"') || element.includes('property="' + name + '"')) ? "" : element);
const strip = html => html.replace(tag, "").replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, "");
const content = (name, value, key = "name") => '<meta ' + key + '="' + name + '" content="' + attr(value) + '">';
const replace = (html, title, description) => removeMeta(html.replace(/<title>[\s\S]*?<\/title>/i, "<title>" + attr(title) + "</title>"), [
  "description", "robots", "googlebot", "bingbot", "og:title", "og:description", "og:url", "twitter:title", "twitter:description",
]);
fs.mkdirSync(output, { recursive: true });
for (const [route, page] of Object.entries(pages)) {
  if (route === "/") continue;
  const url = origin + route;
  const meta = [
    content("description", page.description),
    content("robots", "index, follow, max-image-preview:large"),
    '<link rel="canonical" href="' + url + '">',
    content("og:title", page.title, "property"),
    content("og:description", page.description, "property"),
    content("og:url", url, "property"),
    content("twitter:title", page.title),
    content("twitter:description", page.description),
  ].join("");
  const schema = { "@context":"https://schema.org", "@type":"WebPage", name:page.title, description:page.description, url, inLanguage:"pt-BR", isPartOf:{"@type":"WebSite",name:"ATR SaaS Pro",url:origin+"/"} };
  const json = JSON.stringify(schema).replace(/</g, "\\u003c");
  const html = replace(strip(source), page.title, page.description);
  fs.writeFileSync(path.join(output, route.slice(1) + ".html"), html.replace("</head>", meta + '<script type="application/ld+json">' + json + '</script></head>'));
}
const fallback = replace(strip(source), "ATR SaaS Pro", "");
fs.writeFileSync(path.join(output, "fallback.html"), fallback.replace("</head>", content("robots", "noindex, nofollow") + "</head>"));
