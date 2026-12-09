#!/usr/bin/env node
/**
 * Postbuild prerender: bake per-route SEO metadata + real content into
 * static HTML files under dist/ so crawlers (ChatGPT, Perplexity,
 * Google, Bing) see full content instead of the empty SPA shell.
 *
 * How it works:
 *   - Reads the built dist/index.html as a template.
 *   - For each route in scripts/prerender-content.mjs, produces
 *     dist/<route>/index.html with:
 *       • rewritten <title>, meta description, canonical, og:*, twitter:*
 *       • real HTML content in a <noscript> after an empty <div id="root">
 *         (H1, intro, section headings, key links)
 *   - Real users get the SPA and never see that text: in #root it showed as
 *     plain unstyled text until the app loaded, 8–11 s on slow mobile
 *     (PPS Admin, 2026-11-23: "yes, move it back to noscript"). Search and
 *     AI crawlers that Lovable verifies get the fully rendered page instead.
 *
 * Failures are non-fatal: warnings logged, build continues.
 * Skip entirely with PRERENDER=0.
 */

import { publicSupabaseEnv } from "./lib/load-env.mjs";
import { fetchLivePageRows, loadAppPageRules, pageVisibility } from "./lib/public-pages.mjs";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { routes, SITE, movedPages } from "./prerender-content.mjs";
import { buildMediaAppearanceSchema, buildMediaAppearancePage, serializeMediaAppearanceSchema } from "../src/lib/media-appearance-seo.mjs";
import { blogPostTitle } from "../src/lib/blog-post-seo.mjs";
import { DEFAULT_SHARE_IMAGE_ALT, DEFAULT_SHARE_IMAGE_PATH } from "../src/lib/default-share-image.mjs";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

if (process.env.PRERENDER === "0") {
  console.log("[prerender] skipped (PRERENDER=0)");
  process.exit(0);
}

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

if (!(await exists(DIST))) {
  console.log("[prerender] no dist/ — skipping");
  process.exit(0);
}

// Never fail the build on prerender errors.
process.on("uncaughtException", (err) => {
  console.warn(`[prerender] uncaught: ${err.message}`);
  process.exit(0);
});
process.on("unhandledRejection", (err) => {
  console.warn(`[prerender] rejection: ${err?.message ?? err}`);
  process.exit(0);
});

const escapeHtml = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const escapeAttr = escapeHtml;

const template = await readFile(path.join(DIST, "index.html"), "utf8");
const approvedPages = JSON.parse(await readFile(path.join(ROOT, "src/config/approvedPageMetadata.json"), "utf8"));
// Archived address → the page that replaced it (same list PageGate uses).
const archivedPages = JSON.parse(await readFile(path.join(ROOT, "src/config/archivedPages.json"), "utf8"));
const publicUrl = (value) => value?.startsWith("/") ? SITE + value : value;
// One approved inventory supplies both browser tags and crawler tags.
const approvedRoutes = routes.map((route) => {
  const approved = approvedPages[route.path];
  return approved ? { ...route, ...approved, ogImage: publicUrl(approved.ogImage) } : route;
});
for (const [routePath, approved] of Object.entries(approvedPages)) {
  if (approvedRoutes.some((route) => route.path === routePath)) continue;
  approvedRoutes.push({
    ...approved, path: routePath, h1: approved.title.replace(/ \| Painted Porch Strategies$/, ""),
    intro: approved.description, ogImage: publicUrl(approved.ogImage), sections: [], links: [],
  });
}

/**
 * Replace the first matching tag in the HTML document.
 * Returns unchanged HTML if the pattern doesn't match (never throws).
 */
function replaceTag(html, regex, replacement) {
  return regex.test(html) ? html.replace(regex, replacement) : html;
}

function renderBody(route) {
  const url = SITE + (route.path === "/" ? "" : route.path);
  const sections = (route.sections ?? [])
    .map(
      (s) =>
        `      <section><h2>${escapeHtml(s.h2)}</h2><p>${escapeHtml(
          s.body,
        )}</p></section>`,
    )
    .join("\n");
  const links = (route.links ?? [])
    .map(
      (l) =>
        `        <li><a href="${escapeAttr(l.href)}">${escapeHtml(l.label)}</a></li>`,
    )
    .join("\n");

  // This content lives in a <noscript> beside the empty #root (see buildHtml).
  return `<div style="max-width:760px;margin:2rem auto;padding:1.5rem;font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#1a1a2e">
      <h1>${escapeHtml(route.h1)}</h1>
      <p>${escapeHtml(route.intro)}</p>
${sections}
${
  links
    ? `      <nav aria-label="Explore"><h2>Explore</h2><ul>\n${links}\n        </ul></nav>`
    : ""
}
      <p><a href="${escapeAttr(url)}">${escapeHtml(url)}</a></p>
    </div>`;
}

// Auto-generated Service / Offer JSON-LD keyed by route path. Keeps
// prerender-content.mjs focused on copy while still emitting rich
// structured data for crawlers on our highest-intent pages.
const ORG_REF = { "@id": `${SITE}/#organization` };

// The self-guided Blue Door is retired (PPS-DEC-0017); its old /blue-door
// address redirects to the Organizational Appraisal (PPS-DEC-0018), which is not
// sold directly: it begins with a Decision Clarity Session, so its Offer carries a price
// but no purchase availability. Verified by src/test/blue-door-offer-schema.test.ts.
const SERVICE_LD = {
  "/envision-shift": {
    "@type": "Service",
    name: "The Organizational Appraisal",
    serviceType: "Organizational Appraisal",
    category: "Management Consulting",
    provider: ORG_REF,
    areaServed: { "@type": "Country", name: "United States" },
    offers: {
      "@type": "Offer",
      price: "5900",
      priceSpecification: { "@type": "UnitPriceSpecification", minPrice: 5900, priceCurrency: "USD", billingDuration: "P1M" },
      priceCurrency: "USD",
      url: `${SITE}/envision-shift`,
    },
  },
  // Relaunch (plan Phase 5): The P.A.T.H. replaces /partner, which redirects
  // here. No prices on this page (PPS-DEC-0022).
  "/the-path": {
    "@type": "Service",
    name: "The P.A.T.H.",
    serviceType: "Organizational Change Advisory",
    category: "Management Consulting",
    provider: ORG_REF,
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Three ShIFts",
      itemListElement: [
        { "@type": "Offer", name: "Envision ShIFt — the Organizational Appraisal", url: `${SITE}/envision-shift` },
        { "@type": "Offer", name: "Architect ShIFt", url: `${SITE}/architect-shift` },
        { "@type": "Offer", name: "Embody ShIFt", url: `${SITE}/embody-shift` },
      ],
    },
  },
  "/architect-shift": {
    "@type": "Service",
    name: "Architect ShIFt",
    serviceType: "Executive Strategy & Authorship Intensive and Strategic Sprint",
    category: "Management Consulting",
    provider: ORG_REF,
    areaServed: { "@type": "Country", name: "United States" },
  },
  // Relaunch: Embody ShIFt replaces /partner/embody, which redirects here.
  "/embody-shift": {
    "@type": "Service",
    name: "Embody ShIFt",
    serviceType: "Ongoing Organizational Advisory",
    category: "Management Consulting",
    provider: ORG_REF,
    areaServed: { "@type": "Country", name: "United States" },
  },
  "/leadership-labs/stractical-leader": {
    "@type": "Course",
    name: "The Stractical Leader 6-Week Intensive",
    description:
      "A 6-week Leadership Lab cohort that builds strategic-plus-tactical leadership capacity.",
    provider: ORG_REF,
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "online",
      courseWorkload: "PT18H",
    },
  },
  "/eq": {
    "@type": "Service",
    name: "EQ-i 2.0 Emotional Intelligence Assessment",
    serviceType: "Assessment & Coaching",
    category: "Professional Training",
    provider: ORG_REF,
  },
  "/speaking": {
    "@type": "Service",
    name: "Keynotes & Executive Workshops",
    serviceType: "Speaking & Workshops",
    category: "Professional Speaking",
    provider: ORG_REF,
  },
};

function breadcrumbLd(path) {
  if (path === "/") return null;
  const segments = path.split("/").filter(Boolean);
  const items = [{ name: "Home", url: SITE + "/" }];
  let acc = "";
  for (const seg of segments) {
    acc += `/${seg}`;
    items.push({
      name: seg
        .replace(/-/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()),
      url: SITE + acc,
    });
  }
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  };
}

function autoJsonLd(route) {
  const out = [];
  const svc = SERVICE_LD[route.path];
  if (svc) {
    out.push({
      "@context": "https://schema.org",
      url: SITE + (route.path === "/" ? "" : route.path),
      ...svc,
    });
  }
  const crumbs = breadcrumbLd(route.path);
  if (crumbs) out.push(crumbs);
  return out;
}

function buildHtml(route) {
  const url = SITE + (route.path === "/" ? "" : route.path);
  let html = template;
  // The portico animation belongs to the homepage, not every template-derived page.
  if (route.path !== "/") {
    html = html.replace(/\n\s*<meta property="og:video(?::[^"]*)?"[^>]*>/g, "");
  }

  // Title & meta description
  html = replaceTag(
    html,
    /<title>[\s\S]*?<\/title>/,
    `<title>${escapeHtml(route.title)}</title>`,
  );
  html = replaceTag(
    html,
    /<meta name="description"[^>]*>/,
    `<meta name="description" content="${escapeAttr(route.description)}">`,
  );

  // Canonical
  html = replaceTag(
    html,
    /<link rel="canonical"[^>]*>/,
    `<link rel="canonical" href="${escapeAttr(url)}" />`,
  );

  // Open Graph
  html = replaceTag(
    html,
    /<meta property="og:url"[^>]*>/,
    `<meta property="og:url" content="${escapeAttr(url)}" />`,
  );
  html = replaceTag(
    html,
    /<meta property="og:title"[^>]*>/,
    `<meta property="og:title" content="${escapeAttr(route.ogTitle || route.title)}">`,
  );
  html = replaceTag(
    html,
    /<meta property="og:description"[^>]*>/,
    `<meta property="og:description" content="${escapeAttr(route.ogDescription || route.description)}">`,
  );

  // og:image / twitter:image — the page's own image, else the default Painted Porch card
  // (PPS Admin, 2026-11-23: "Dark works"). The homepage keeps the template's portico.
  const defaultShare = !route.ogImage && route.path !== "/";
  if (route.ogImage || defaultShare) {
    const img = route.ogImage || SITE + DEFAULT_SHARE_IMAGE_PATH;
    html = replaceTag(
      html,
      /<meta property="og:image"[^>]*>/,
      `<meta property="og:image" content="${escapeAttr(img)}">`,
    );
    html = replaceTag(
      html,
      /<meta name="twitter:image"[^>]*>/,
      `<meta name="twitter:image" content="${escapeAttr(img)}">`,
    );
    if (defaultShare) {
      // The card is 1200x630 like the template's hints; only its description differs.
      html = replaceTag(
        html,
        /<meta property="og:image:alt"[^>]*>/,
        `<meta property="og:image:alt" content="${escapeAttr(DEFAULT_SHARE_IMAGE_ALT)}">`,
      );
    } else {
      // Strip fixed 1200x630 dimension hints — per-route images may differ.
      html = html
        .replace(/\n\s*<meta property="og:image:width"[^>]*>/g, "")
        .replace(/\n\s*<meta property="og:image:height"[^>]*>/g, "");
    }
    if (route.ogImageAlt) {
      html = replaceTag(
        html,
        /<meta property="og:image:alt"[^>]*>/,
        `<meta property="og:image:alt" content="${escapeAttr(route.ogImageAlt)}">`,
      );
    }
  }

  // og:type — default "website"; blog posts pass "article".
  if (route.ogType) {
    html = replaceTag(
      html,
      /<meta property="og:type"[^>]*>/,
      `<meta property="og:type" content="${escapeAttr(route.ogType)}">`,
    );
  }

  // Article-only tags (published_time, author).
  if (route.ogType === "article") {
    const articleTags = [];
    if (route.publishedTime)
      articleTags.push(
        `<meta property="article:published_time" content="${escapeAttr(route.publishedTime)}">`,
      );
    if (route.author)
      articleTags.push(
        `<meta property="article:author" content="${escapeAttr(route.author)}">`,
      );
    if (articleTags.length) {
      html = replaceTag(
        html,
        /<\/head>/,
        `    ${articleTags.join("\n    ")}\n  </head>`,
      );
    }
  }

  // Twitter
  html = replaceTag(
    html,
    /<meta name="twitter:title"[^>]*>/,
    `<meta name="twitter:title" content="${escapeAttr(route.ogTitle || route.title)}">`,
  );
  html = replaceTag(
    html,
    /<meta name="twitter:description"[^>]*>/,
    `<meta name="twitter:description" content="${escapeAttr(route.ogDescription || route.description)}">`,
  );
  if (route.robots) {
    const robotsTag = `<meta name="robots" content="${escapeAttr(route.robots)}">`;
    html = /<meta name="robots"[^>]*>/.test(html)
      ? replaceTag(html, /<meta name="robots"[^>]*>/, robotsTag)
      : html.replace("</head>", `${robotsTag}\n</head>`);
  }

  // Per-route JSON-LD (Service, BreadcrumbList, etc.) injected right
  // before </head> so it stacks with the sitewide Organization/WebSite
  // graph already in the template.
  const jsonLd = [...(route.jsonLd ?? []), ...autoJsonLd(route)];
  if (jsonLd.length) {
    const scripts = jsonLd
      .map(
        (obj) =>
          `<script type="application/ld+json">${serializeMediaAppearanceSchema(obj)}</script>`,
      )
      .join("\n    ");
    html = replaceTag(html, /<\/head>/, `    ${scripts}\n  </head>`);
  }

  // Crawler text sits in <noscript>, not in #root: in #root visitors saw it
  // as plain unstyled text until React mounted, about 0.5 s on desktop and
  // 8–11 s on slow mobile (measured 2026-11-23). Commit 0d2ad4a first moved
  // it here for the same reason; 5ad82b0 moved it back into #root.
  html = replaceTag(
    html,
    /<div id="root">[\s\S]*?<\/div>/,
    `<div id="root"></div><noscript>${renderBody(route)}</noscript>`,
  );

  return html;
}

let ok = 0;
let failed = 0;

// Prerender only pages the public can see. A Draft page's real content in
// static HTML would reach crawlers while visitors get Coming Soon. If page
// status can't be read, every route is prerendered as before.
let visibility = null;
const publicEnv = publicSupabaseEnv();
if (publicEnv) {
  try {
    visibility = pageVisibility(await fetchLivePageRows(publicEnv), loadAppPageRules(ROOT));
  } catch (err) {
    console.warn(`[prerender] page status unavailable (${err.message}) — prerendering every route`);
  }
} else {
  console.warn("[prerender] no Supabase env — prerendering every route");
}
const isPublicPage = (p) => !visibility || visibility.isPublic(p);
let notLive = 0;

// Private access URLs must never inherit the homepage's indexable fallback.
const accessPage = {
  path: "/burnout-access", title: "Burnout Recovery Resources | Painted Porch Strategies",
  description: "A curated toolkit for spotting, squashing, and preventing burnout. Videos, guides, and mindfulness practices from Painted Porch Strategies.",
  h1: "Burnout-Busting Resources", intro: "", sections: [], links: [],
  robots: "noindex, nofollow",
};
for (const candidate of [...approvedRoutes.filter((r) => r.path !== accessPage.path), accessPage]) {
  const isLive = isPublicPage(candidate.path);
  // An unfinished (draft) page gets the Coming Soon page, kept out of search, and
  // none of its real copy (PPS Admin, 2026-11-23). It matches src/pages/pps/ComingSoon.tsx.
  const route = isLive ? candidate : {
    path: candidate.path, title: "Coming Soon | Painted Porch Strategies",
    description: "We're building something here. Check back soon, or get in touch.",
    h1: "Painting this porch as we speak",
    intro: "We're still adding the finishing brushstrokes. Pull up a chair and check back soon, or reach out and we'll let you know when it's ready.",
    robots: "noindex, nofollow", sections: [], links: [],
  };
  if (!isLive) notLive++;
  try {
    const html = buildHtml(route);
    const outDir =
      route.path === "/" ? DIST : path.join(DIST, route.path.replace(/^\//, ""));
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, "index.html"), html, "utf8");
    console.log(`[prerender] ✓ ${route.path}`);
    ok++;
  } catch (err) {
    console.warn(`[prerender] ✗ ${route.path} — ${err.message}`);
    failed++;
  }
}

// ── Moved pages: stub pages at the old addresses ──────────────────────
// PPS-DEC-0025 amendment (PPS Admin, 2026-11-06): the pages under /partner/ignite and
// /partner/amplify moved to top-level addresses. The site has no server-side redirects,
// so each old address gets the new page's title, description and H1, a canonical link
// to the new address, and an immediate forward that keeps the ?query and #anchor (a
// refresh tag covers visitors without JavaScript). The React route forwards too.
// Archived pages forward the same way, kept out of search (PPS Admin, 2026-11-23: "If its
// archived it should redirect"); PageGate forwards visitors in the app.
const forwards = [
  ...movedPages.filter((p) => p.from !== "/media"),
  { from: "/media", to: "/speaking/media", noindex: true },
  ...Object.entries(archivedPages).map(([from, to]) => ({ from, to, noindex: true })),
];
for (const { from, to, noindex } of forwards) {
  if (!isPublicPage(to)) {
    console.log(`[prerender] – moved ${from} → ${to} (${to} not live; left to the app)`);
    notLive++;
    continue;
  }
  const target = approvedRoutes.find((entry) => entry.path === to);
  if (!target) {
    console.warn(`[prerender] ✗ moved ${from}: no route for ${to}`);
    failed++;
    continue;
  }
  try {
    const dest = SITE + to;
    const forward =
      `<script>location.replace(${JSON.stringify(to)} + location.search + location.hash);</script>\n` +
      `<noscript><meta http-equiv="refresh" content="0; url=${escapeAttr(dest)}"></noscript>\n`;
    const html = buildHtml(noindex ? { ...target, robots: "noindex, follow" } : target)
      .replace("<head>", `<head>\n${forward}`);
    const outDir = path.join(DIST, from.replace(/^\//, ""));
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, "index.html"), html, "utf8");
    console.log(`[prerender] ✓ ${from} → ${to}`);
    ok++;
  } catch (err) {
    console.warn(`[prerender] ✗ moved ${from} — ${err.message}`);
    failed++;
  }
}

// ── Dynamic: prerender blog posts from Supabase ─────────────────────
// Pulls published + scheduled posts and generates
// dist/resources/insights/<slug>/index.html for each one. Non-fatal
// on any error (network, missing env, schema drift).
const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const SUPABASE_ANON =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "";

async function prerenderBlogPosts() {
  if (!SUPABASE_URL || !SUPABASE_ANON) {
    console.log("[prerender] blog: no Supabase env — skipping");
    return { ok: 0, failed: 0 };
  }
  let posts = [];
  try {
    const url = `${SUPABASE_URL}/rest/v1/blog_posts?select=slug,title,excerpt,seo_title,seo_description,cover_image_url,publish_date&status=in.(published,scheduled)&order=publish_date.desc&limit=500`;
    const res = await fetch(url, {
      headers: { apikey: SUPABASE_ANON, authorization: `Bearer ${SUPABASE_ANON}` },
    });
    if (!res.ok) {
      console.warn(`[prerender] blog: fetch ${res.status} — skipping`);
      return { ok: 0, failed: 0 };
    }
    posts = await res.json();
  } catch (err) {
    console.warn(`[prerender] blog: fetch failed — ${err.message}`);
    return { ok: 0, failed: 0 };
  }

  let ok = 0;
  let failed = 0;
  for (const post of posts) {
    if (!post?.slug) continue;
    try {
      const path_ = `/resources/insights/${post.slug}`;
      const seoTitle = post.seo_title || post.title;
      // Brand once at the end, as on the post page (src/lib/blog-post-seo.mjs).
      const title = blogPostTitle(post) || "Insight | Painted Porch Strategies";
      const description =
        post.seo_description || post.excerpt ||
        "Insight from Painted Porch Strategies on change origination, Phase Zero™ strategy, and Stoic leadership.";
      const route = {
        path: path_,
        title,
        description,
        ogTitle: seoTitle,
        ogDescription: description,
        h1: post.title || "Insight",
        intro: post.excerpt || description,
        ogImage: post.cover_image_url || undefined,
        ogImageAlt: post.title ? `Cover image for ${post.title}` : undefined,
        ogType: "article",
        publishedTime: post.publish_date || undefined,
        author: "Painted Porch Strategies",
        sections: [],
        links: [
          { href: "/resources/insights", label: "All insights" },
          { href: "/resources", label: "Resources hub" },
          { href: "/blue-door", label: "The Blue Door" },
          { href: "/contact", label: "Contact us" },
        ],
      };
      const html = buildHtml(route);
      const outDir = path.join(DIST, path_.replace(/^\//, ""));
      await mkdir(outDir, { recursive: true });
      await writeFile(path.join(outDir, "index.html"), html, "utf8");
      ok++;
    } catch (err) {
      console.warn(`[prerender] blog ✗ ${post.slug} — ${err.message}`);
      failed++;
    }
  }
  console.log(`[prerender] blog — ${ok} ok, ${failed} failed`);
  return { ok, failed };
}

async function prerenderMediaAppearances() {
  if (!SUPABASE_URL || !SUPABASE_ANON) {
    console.warn("[prerender] media: no public credentials, summaries unavailable");
    return;
  }
  try {
    const fields = "id,review_status,title,media_type,show_name,description,seo_title,seo_description,seo_keywords,aeo_tags,geo_tags,external_url,thumbnail_url,appearance_date,media_appearance_categories(blog_categories(title))";
    const appearances = [];
    // Fetch every approved entry, not just the first gallery page or API range.
    for (let offset = 0; ; offset += 500) {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/media_appearances?select=${fields}&review_status=eq.published&order=featured.desc,appearance_date.desc.nullslast,created_at.desc,id.asc&limit=500&offset=${offset}`, {
        headers: { apikey: SUPABASE_ANON, authorization: `Bearer ${SUPABASE_ANON}` },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`fetch status ${response.status}`);
      const batch = await response.json();
      appearances.push(...batch);
      if (batch.length < 500) break;
    }
    const route = approvedRoutes.find((entry) => entry.path === "/speaking/media");
    if (!route) throw new Error("media route missing");
    const schema = buildMediaAppearanceSchema(appearances);
    const script = `<script id="media-appearances-jsonld" type="application/ld+json">${serializeMediaAppearanceSchema(schema)}</script>`;
    const html = buildHtml(route).replace("</head>", `${script}\n</head>`);
    await writeFile(path.join(DIST, "speaking/media/index.html"), html, "utf8");
    for (const appearance of appearances) {
      const metadata = buildMediaAppearancePage(appearance);
      if (!metadata) continue;
      if (appearance.thumbnail_url) {
        try {
          let imageBuffer;
          if (appearance.thumbnail_url.startsWith("/") && !appearance.thumbnail_url.startsWith("//")) {
            const publicRoot = path.join(ROOT, "public");
            const localImage = path.resolve(publicRoot, `.${appearance.thumbnail_url}`);
            if (!localImage.startsWith(`${publicRoot}${path.sep}`)) throw new Error("invalid local image path");
            imageBuffer = await readFile(localImage);
          } else {
            const image = await fetch(appearance.thumbnail_url, { signal: AbortSignal.timeout(15000) });
            if (!image.ok) throw new Error(`image status ${image.status}`);
            imageBuffer = Buffer.from(await image.arrayBuffer());
          }
          const imageDir = path.join(DIST, "media-share");
          await mkdir(imageDir, { recursive: true });
          await sharp(imageBuffer).rotate().resize(1200, 630, { fit: "cover" }).jpeg({ quality: 80 }).toFile(path.join(imageDir, `${appearance.id}.jpg`));
        } catch (error) {
          console.warn(`[prerender] media image ${appearance.id}: ${error.message}`);
          metadata.ogImage = undefined;
        }
      }
      const detailRoute = {
        ...metadata, h1: appearance.title, intro: appearance.description || metadata.description,
        ogImageAlt: appearance.title, publishedTime: appearance.appearance_date,
        jsonLd: [metadata.jsonLd], sections: [],
        links: [{ href: "/speaking/media", label: "As Seen On" }, ...(appearance.external_url ? [{ href: appearance.external_url, label: appearance.show_name || "Original publication" }] : [])],
      };
      let detailHtml = buildHtml(detailRoute).replace("</head>", `<meta name="keywords" content="${escapeAttr(metadata.keywords.join(", "))}" />\n</head>`);
      if (!metadata.ogImage) detailHtml = detailHtml.replace(/<meta (?:property="og:image[^\"]*"|name="twitter:image")[^>]*>/g, "");
      if (appearance.thumbnail_url) detailHtml = detailHtml.replace("</h1>", `</h1><img src="${escapeAttr(appearance.thumbnail_url)}" alt="${escapeAttr(appearance.title)}" width="1200" style="max-width:100%;height:auto" />`);
      const outDir = path.join(DIST, metadata.path.replace(/^\//, ""));
      await mkdir(outDir, { recursive: true });
      await writeFile(path.join(outDir, "index.html"), detailHtml, "utf8");
    }
    console.log(`[prerender] media: ${appearances.length} approved summaries`);
  } catch (error) {
    console.warn(`[prerender] media: summaries unavailable (${error.message})`);
  }
}

await prerenderMediaAppearances();
const blog = await prerenderBlogPosts();

console.log(
  `[prerender] done — ${ok + blog.ok} ok, ${failed + blog.failed} failed, ${notLive} not live`,
);
process.exit(0);
