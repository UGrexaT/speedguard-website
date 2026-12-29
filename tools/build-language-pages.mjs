// Builds the app page in every language listed in tools/languages/languages.json
// from tools/languages/<code>.json, and keeps the language links (hreflang and
// footer) of the English, German and French home pages and the sitemap in step.
// The German and French pages themselves are written by hand in de/ and fr/.
// Usage: node tools/build-language-pages.mjs [--check]
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "tools", "languages");
const checkOnly = process.argv.includes("--check");
const site = "https://speedguard.net";
const languages = JSON.parse(readFileSync(join(dir, "languages.json"), "utf8"));
const source = JSON.parse(readFileSync(join(dir, "en.json"), "utf8"));
const lastmod = "2026-12-28";

const all = [
  { code: "en", hreflang: "en", lang: "en", name: "English", url: `${site}/`, file: "index.html" },
  { code: "de", hreflang: "de", lang: "de", name: "Deutsch", url: `${site}/de/`, file: "de/index.html" },
  { code: "fr", hreflang: "fr", lang: "fr", name: "Français", url: `${site}/fr/`, file: "fr/index.html" },
  ...languages.map((l) => ({ ...l, url: `${site}/${l.code}/`, file: `${l.code}/index.html` }))
];

const esc = (s) => s.replace(/&(?!nbsp;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s) => esc(s).replace(/"/g, "&quot;");
const problems = [];

// Reuse the drawings from the German page, so there is one place to change them.
const german = readFileSync(join(root, "de", "index.html"), "utf8").replace(/\r\n/g, "\n");
const pick = (re, what) => {
  const m = german.match(re);
  if (!m) throw new Error(`de/index.html: ${what} not found`);
  return m[0];
};
const brandMark = pick(/<span class="brand-mark"[\s\S]*?<\/svg>\s*<\/span>/, "brand mark");
const playMark = pick(/<span class="play-mark"[\s\S]*?<\/svg>\s*<\/span>/, "play mark");
const appleMark = pick(/<span class="apple-mark"[\s\S]*?<\/svg>\s*<\/span>/, "apple mark");
const noteMark = pick(/<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 22 20[\s\S]*?<\/svg>/, "note mark");
const beacon = pick(/ {2}<!-- Cloudflare Web Analytics[^\n]*/, "analytics beacon");

const alternates = () =>
  all.map((l) => `  <link rel="alternate" hreflang="${l.hreflang}" href="${l.url}">`)
    .concat(`  <link rel="alternate" hreflang="x-default" href="${site}/">`)
    .join("\n");

const footerLanguages = (current, up) =>
  all.map((l) => `      <a href="${up}${l.file}" lang="${l.lang}" hreflang="${l.hreflang}"${l.code === current ? ' aria-current="page"' : ""}>${l.name}</a>`).join("\n");

function strings(l) {
  const t = JSON.parse(readFileSync(join(dir, `${l.code}.json`), "utf8"));
  for (const key of Object.keys(source)) {
    if (typeof t[key] !== "string" || (t[key].trim() === "" && key !== "storeNote")) problems.push(`${l.code}: ${key} is missing`);
    const want = (source[key].match(/\{\w+\}/g) || []).sort().join();
    const have = ((t[key] || "").match(/\{\w+\}/g) || []).sort().join();
    if (want !== have) problems.push(`${l.code}: ${key} has ${have || "no placeholders"}, needs ${want || "none"}`);
  }
  for (const key of Object.keys(t)) if (!(key in source)) problems.push(`${l.code}: ${key} is not in en.json`);
  const fill = (s) => (s || "").replace(/\{(app|speeding|supervisor)\}/g, (_, k) => l[k]);
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, fill(v)]));
}

const faqNumbers = Object.keys(source).filter((k) => /^q\d+$/.test(k)).map((k) => k.slice(1));

function page(l) {
  const t = strings(l);
  const h = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, esc(v)]));
  const a = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, attr(v)]));
  const url = `${site}/${l.code}/`;
  const play = `https://play.google.com/store/apps/details?id=net.speedguard&amp;hl=${l.play}&amp;referrer=utm_source%3Dweb%26utm_medium%3Dorganic%26utm_campaign%3Dseo-${l.tag}`;
  const apple = `https://apps.apple.com/app/speedguard-speed-limit-alerts/id6794127435?pt=129214629&amp;ct=web-${l.tag}&amp;mt=8`;
  const app = (id, os, description, install) => ({
    "@type": "MobileApplication",
    "@id": `${url}#${id}`,
    name: l.app,
    alternateName: [...new Set(["SpeedGuard: Speed Limit Alerts", "SpeedGuard"])].filter((n) => n !== l.app),
    operatingSystem: os,
    applicationCategory: "TravelApplication",
    inLanguage: l.lang,
    description,
    installUrl: install,
    sameAs: install,
    offers: { "@type": "Offer", price: "0", priceCurrency: l.currency },
    publisher: { "@id": `${site}/#org` }
  });
  const json = (o) => JSON.stringify(o, null, 2).replace(/</g, "\\u003c").replace(/^/gm, "  ");
  const graph = json({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${site}/#org`,
        name: "17920318 CANADA INC.",
        alternateName: ["SpeedGuard", "Vehicle Speeding Guard", "UGrexa Software"],
        url: `${site}/`,
        logo: `${site}/app-icon.png`
      },
      app("android", "Android 7.0 or later", t.schemaAndroid, "https://play.google.com/store/apps/details?id=net.speedguard"),
      app("iphone", "iOS 15.1 or later", t.schemaIphone, "https://apps.apple.com/app/speedguard-speed-limit-alerts/id6794127435")
    ]
  });
  const faq = json({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqNumbers.map((n) => ({
      "@type": "Question",
      name: t[`q${n}`],
      acceptedAnswer: { "@type": "Answer", text: t[`a${n}`] }
    }))
  });
  const stores = () => `<div class="cta-actions" role="group" aria-label="${a.storesAria}">
          <a class="button store-button" href="${play}" aria-label="${a.playAria}">
            ${playMark}
            <span class="store-label"><small>${h.playSmall}</small><strong>${l.playName || "Google Play"}</strong></span>
          </a>
          <a class="button store-button app-store-button" href="${apple}" aria-label="${a.appStoreAria}">
            ${appleMark}
            <span class="store-label"><small>${h.appStoreSmall}</small><strong>${l.appStoreName || "App Store"}</strong></span>
          </a>
        </div>`;
  const note = h.storeNote ? `\n        <p class="store-note">${h.storeNote}</p>` : "";
  const row = (...cells) => `                  <tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
  const privacy = h.dataP2
    .replace("{privacyAndroid}", `<a href="../privacy.html">${h.privacyAndroid}</a>`)
    .replace("{privacyIphone}", `<a href="../privacy-ios.html">${h.privacyIphone}</a>`);

  return `<!doctype html>
<html lang="${l.lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${h.title}</title>
  <meta name="description" content="${a.description}">
  <meta name="robots" content="index, follow">
  <meta name="apple-itunes-app" content="app-id=6794127435">
  <link rel="canonical" href="${url}">
${alternates()}
  <meta property="og:title" content="${a.ogTitle}">
  <meta property="og:description" content="${a.ogDescription}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${site}/share.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${a.ogTitle}">
  <meta name="twitter:description" content="${a.ogDescription}">
  <meta name="twitter:image" content="${site}/share.png">
  <link rel="icon" href="../favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="../styles.css">
  <script type="application/ld+json">
${graph}
  </script>
  <script type="application/ld+json">
${faq}
  </script>
${beacon}
</head>
<body>
  <a class="skip-link" href="#main">${h.skip}</a>
  <header class="site-header">
    <div class="nav-wrap">
      <a class="brand" href="index.html" aria-label="${a.homeAria}">
        ${brandMark}
        <span class="brand-copy"><span>Speed</span><strong>Guard</strong></span>
      </a>
      <button class="nav-toggle" type="button" data-nav-toggle aria-controls="site-nav" aria-expanded="false">
        <span class="nav-toggle-bars" aria-hidden="true"><i></i><i></i><i></i></span>
        <span data-nav-label data-label-open="${a.menuOpen}" data-label-close="${a.menuClose}">${h.menuOpen}</span>
      </button>
      <nav class="site-nav" id="site-nav" data-site-nav aria-label="${a.navAria}">
        <a href="index.html" aria-current="page">${h.navHome}</a>
        <a href="#features">${h.navFeatures}</a>
        <a href="#prices">${h.navPrices}</a>
        <a href="#faq">${h.navFaq}</a>
        <a href="../index.html" lang="en" hreflang="en">English</a>
        <a class="nav-store" href="${play}" aria-label="${a.playAria}">Google Play</a>
        <a class="nav-store nav-store-app" href="${apple}" aria-label="${a.appStoreAria}">App Store</a>
      </nav>
    </div>
  </header>

  <main id="main" class="content-page">
    <div class="wrap">
      <header class="page-header">
        <p class="eyebrow">${h.eyebrow}</p>
        <h1>${h.h1}</h1>
        <p class="lead">${h.lead}</p>
        <div class="answer-box">
          <span class="answer-label">${h.answerLabel}</span>
          <p>${h.answer}</p>
        </div>
        ${stores()}${note}
        <p class="page-meta">${h.pageMeta}</p>
      </header>

      <div class="legal-layout guide-layout">
        <aside class="toc" aria-label="${a.onThisPage}">
          <p>${h.onThisPage}</p>
          <a href="#features">${h.tocFeatures}</a>
          <a href="#android">Android</a>
          <a href="#iphone">iPhone</a>
          <a href="#prices">${h.tocPrices}</a>
          <a href="#data">${h.tocData}</a>
          <a href="#which-app">${h.tocWhich}</a>
          <a href="#faq">${h.tocFaq}</a>
        </aside>

        <article class="legal-content guide-content">
          <section id="features" aria-labelledby="features-title">
            <h2 id="features-title">${h.featuresH2}</h2>
            <ul>
${[1, 2, 3, 4, 5, 6].map((n) => `              <li>${h[`feature${n}`]}</li>`).join("\n")}
            </ul>
          </section>

          <section id="android" aria-labelledby="android-title">
            <h2 id="android-title">${h.androidH2}</h2>
            <p>${h.androidP1}</p>
            <p>${h.androidP2}</p>
          </section>

          <section id="iphone" aria-labelledby="iphone-title">
            <h2 id="iphone-title">${h.iphoneH2}</h2>
            <p>${h.iphoneP1}</p>
            <p>${h.iphoneP2}</p>
          </section>

          <section aria-labelledby="cta-title">
            <aside class="guide-cta" aria-labelledby="cta-title">
              <p class="eyebrow"><span></span> ${h.ctaEyebrow}</p>
              <h2 id="cta-title">${h.ctaH2}</h2>
              <p>${h.ctaP}</p>
              ${stores()}
              <p class="data-note">
                ${noteMark}
                <span><strong>${h.noteStrong}</strong> ${h.noteText}</span>
              </p>
            </aside>
          </section>

          <section id="prices" aria-labelledby="prices-title">
            <h2 id="prices-title">${h.pricesH2}</h2>
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr><th>&nbsp;</th><th>${h.thFree}</th><th>${h.thPremium}</th></tr>
                </thead>
                <tbody>
${[
  row("Android", h.rowAndroidFree, h.rowAndroidPremium),
  row("iPhone", h.rowIphoneFree, h.rowIphonePremium),
  row(h.rowAlert, h.rowAlertFree, h.rowAlertPremium),
  row(h.rowLimits, h.rowLimitsFree, h.rowLimitsPremium),
  row(h.rowAds, h.yes, h.no),
  row(h.rowSupervisor, h.no, h.rowSupervisorPremium)
].join("\n")}
                </tbody>
              </table>
            </div>
            <p class="table-note">${h.tableNote}</p>
          </section>

          <section id="data" aria-labelledby="data-title">
            <h2 id="data-title">${h.dataH2}</h2>
            <p>${h.dataP1}</p>
            <p>${privacy}</p>
          </section>

          <section id="which-app" aria-labelledby="which-app-title">
            <h2 id="which-app-title">${h.whichH2}</h2>
            <p>${h.whichP1}</p>
            <p>${h.whichP2}</p>
          </section>

          <section id="faq" aria-labelledby="faq-title">
            <h2 id="faq-title">${h.faqH2}</h2>
            <div class="faq-list">
${faqNumbers.map((n) => `              <details class="faq-item">
                <summary>${h[`q${n}`]}</summary>
                <p>${h[`a${n}`]}</p>
              </details>`).join("\n")}
            </div>
          </section>
        </article>
      </div>
    </div>
  </main>

  <footer class="site-footer">
    <nav class="footer-guides" aria-label="${a.langsLabel}">
      <p>${h.langsLabel}</p>
${footerLanguages(l.code, "../")}
    </nav>
    <div class="footer-wrap">
      <div>
        <p>${h.footMade}</p>
        <p>&copy; <span data-year>2026</span> 17920318 CANADA INC. ${h.footRights}</p>
      </div>
      <nav class="footer-links" aria-label="${a.footAria}">
        <a href="index.html" aria-current="page">${h.navHome}</a>
        <a href="../privacy.html">${h.footPrivacy}</a>
        <a href="../privacy-ios.html">${h.footPrivacyIphone}</a>
        <a href="../terms.html">${h.footTerms}</a>
        <a href="../support.html">${h.footHelp}</a>
      </nav>
    </div>
  </footer>
  <script src="../script.js" defer></script>
</body>
</html>
`;
}

const output = [];
for (const l of languages) {
  if (!existsSync(join(dir, `${l.code}.json`))) {
    problems.push(`${l.code}: tools/languages/${l.code}.json does not exist`);
    continue;
  }
  output.push([`${l.code}/index.html`, page(l)]);
}

// English, German and French home pages: language links only.
for (const code of ["en", "de", "fr"]) {
  const { file } = all.find((x) => x.code === code);
  const raw = readFileSync(join(root, file), "utf8");
  const crlf = raw.includes("\r\n");
  let text = raw.replace(/\r\n/g, "\n");
  const head = /(?: {2}<link rel="alternate" hreflang="[^"]+" href="[^"]+">\n)+/;
  const foot = /(<nav class="footer-guides" aria-label="[^"]+">\n {6}<p>(?:Languages|Sprachen|Langues)<\/p>\n)(?: {6}<a [^\n]*<\/a>\n)+/;
  if (!head.test(text) || !foot.test(text)) throw new Error(`${file}: language links not found`);
  text = text.replace(head, () => `${alternates()}\n`);
  text = text.replace(foot, (_, start) => `${start}${footerLanguages(code, code === "en" ? "" : "../")}\n`);
  output.push([file, crlf ? text.replace(/\n/g, "\r\n") : text]);
}

const mapRaw = readFileSync(join(root, "sitemap.xml"), "utf8");
let map = mapRaw.replace(/\r\n/g, "\n");
for (const l of languages) {
  const loc = `<loc>${site}/${l.code}/</loc>`;
  if (!map.includes(loc)) map = map.replace("</urlset>", `  <url>\n    ${loc}\n    <lastmod>${lastmod}</lastmod>\n  </url>\n</urlset>`);
}
output.push(["sitemap.xml", mapRaw.includes("\r\n") ? map.replace(/\n/g, "\r\n") : map]);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
let changed = 0;
for (const [file, text] of output) {
  const path = join(root, file);
  if (existsSync(path) && readFileSync(path, "utf8") === text) continue;
  changed += 1;
  if (!checkOnly) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
}
console.log(`${output.length} files, ${changed} ${checkOnly ? "out of date" : "written"}`);
if (checkOnly && changed) process.exit(1);
