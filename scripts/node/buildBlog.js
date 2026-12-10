#!/usr/bin/env node

const fs = require("node:fs/promises");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const {
  getPublishedBlogPostsWithContent
} = require("../../backend/node/services/blogPosts");
const {
  escapeHtml,
  renderMarkdown,
  renderRssFeed,
  safeMarkdownUrl
} = require("../../backend/node/services/blogContent");

const ROOT_DIRECTORY = path.resolve(__dirname, "../..");
const PUBLIC_DIRECTORY = path.join(ROOT_DIRECTORY, "public");
const BLOG_DIRECTORY = path.join(PUBLIC_DIRECTORY, "blog");
const TEMPLATE_FILE = path.join(ROOT_DIRECTORY, "scripts", "templates", "blog-post.html");
const SITEMAP_FILE = path.join(PUBLIC_DIRECTORY, "sitemap.xml");
const STATIC_ROUTES = [
  "/index.html",
  "/about.html",
  "/projects.html",
  "/services.html",
  "/contact.html",
  "/blog/",
  "/updates.html",
  "/privacy.html",
  "/project-portfolio-platform.html",
  "/project-testing-assignment.html"
];

const getStaticSiteBaseUrl = async () => {
  const blogIndex = await fs.readFile(path.join(BLOG_DIRECTORY, "index.html"), "utf8");
  const canonical = blogIndex.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1];
  if (!canonical) {
    throw new Error("The blog index must have a canonical URL before generating posts.");
  }

  const canonicalUrl = new URL(canonical);
  if (!canonicalUrl.pathname.endsWith("/blog/")) {
    throw new Error("The blog canonical URL must end in /blog/.");
  }

  const basePath = canonicalUrl.pathname.replace(/\/blog\/$/, "").replace(/\/+$/, "");
  return `${canonicalUrl.origin}${basePath}`;
};

const requireDate = (value, label) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`Invalid ${label} date: ${String(value)}`);
  }
  return date;
};

const renderTableOfContents = (toc) => {
  if (toc.length === 0) {
    return "";
  }
  const links = toc.map(({ id, level, title }) =>
    `<li class="toc-level-${level}"><a href="#${escapeHtml(id)}">${escapeHtml(title)}</a></li>`
  ).join("");

  return `<nav class="blog-toc" aria-labelledby="blog-toc-heading">
            <h2 id="blog-toc-heading" data-i18n="blog_toc_title">In this article</h2>
            <ol>${links}</ol>
          </nav>`;
};

const renderResources = (links) => {
  const safeLinks = (Array.isArray(links) ? links : []).flatMap((link) => {
    const url = safeMarkdownUrl(link?.url);
    if (!url || !link?.label) {
      return [];
    }
    const target = /^https?:\/\//i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : "";
    return [`<li><a class="btn secondary" href="${escapeHtml(url)}"${target}>${escapeHtml(link.label)}</a></li>`];
  });

  if (safeLinks.length === 0) {
    return "";
  }
  return `<section class="blog-article-resources" aria-labelledby="blog-resources-heading">
            <h2 id="blog-resources-heading" data-i18n="blog_resources_title">Project links</h2>
            <ul class="blog-resource-links">${safeLinks.join("")}</ul>
          </section>`;
};

const renderRelatedPosts = (post, posts) => {
  const relatedSlugs = Array.isArray(post.related) ? post.related : [];
  const relatedPosts = relatedSlugs
    .map((slug) => posts.find((candidate) => candidate.slug === slug))
    .filter((candidate) => candidate && candidate.slug !== post.slug)
    .slice(0, 3);

  return relatedPosts.map((related) => `
    <article class="blog-related-card">
      <p class="blog-category">${escapeHtml(related.category || "General")}</p>
      <h3><a href="/blog/${encodeURIComponent(related.slug)}/">${escapeHtml(related.title)}</a></h3>
      <p>${escapeHtml(related.excerpt || related.description || "")}</p>
    </article>
  `.trim()).join("\n");
};

const renderPostPage = (template, post, posts, siteBaseUrl) => {
  const publishedDate = requireDate(post.published_date, "published");
  const updatedDate = requireDate(post.updated_date || post.published_date, "updated");
  const { html: contentHtml, toc } = renderMarkdown(post.content);
  const readTime = Math.max(1, Math.floor(Number(post.readTimeMinutes) || 1));
  const description = String(post.description || post.excerpt || "");
  const canonicalUrl = `${siteBaseUrl}/blog/${encodeURIComponent(post.slug)}/`;
  const replacements = {
    TITLE: escapeHtml(post.title),
    DESCRIPTION: escapeHtml(description),
    AUTHOR: escapeHtml(post.author || "Soeraj Balak"),
    CATEGORY: escapeHtml(post.category || "General"),
    CANONICAL_URL: escapeHtml(canonicalUrl),
    PUBLISHED_DATE: escapeHtml(publishedDate.toISOString()),
    PUBLISHED_DISPLAY: escapeHtml(publishedDate.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric"
    })),
    UPDATED_DATE: updatedDate.toISOString().slice(0, 10),
    UPDATED_DISPLAY: escapeHtml(updatedDate.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric"
    })),
    EXCERPT: escapeHtml(post.excerpt || ""),
    READ_TIME: String(readTime),
    TOC: renderTableOfContents(toc),
    CONTENT: contentHtml,
    RESOURCES: renderResources(post.links),
    RELATED_POSTS: renderRelatedPosts(post, posts),
    SITE_HEADER: "",
    SITE_FOOTER: ""
  };

  return Object.entries(replacements).reduce(
    (html, [key, value]) => html.split(`{{${key}}}`).join(value),
    template
  );
};

const renderSitemap = (posts, siteBaseUrl) => {
  const siteLastmod = String(process.env.SITEMAP_LASTMOD || new Date().toISOString().slice(0, 10));
  const urls = [
    ...STATIC_ROUTES.map((route) => ({ route, lastmod: siteLastmod })),
    ...posts.map((post) => ({
      route: `/blog/${post.slug}/`,
      lastmod: requireDate(post.updated_date || post.published_date, "updated").toISOString().slice(0, 10)
    }))
  ];
  const entries = urls.map(({ route, lastmod }) =>
    `  <url>\n    <loc>${escapeHtml(`${siteBaseUrl}${route}`)}</loc>\n    <lastmod>${escapeHtml(lastmod)}</lastmod>\n  </url>`
  ).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
};

const buildBlog = async () => {
  const [template, siteBaseUrl, posts] = await Promise.all([
    fs.readFile(TEMPLATE_FILE, "utf8"),
    getStaticSiteBaseUrl(),
    getPublishedBlogPostsWithContent()
  ]);
  if (posts.length === 0) {
    throw new Error("Publish at least one blog post before generating blog pages.");
  }

  for (const post of posts) {
    const pageDirectory = path.join(BLOG_DIRECTORY, post.slug);
    await fs.mkdir(pageDirectory, { recursive: true });
    const pagePath = path.join(pageDirectory, "index.html");
    const html = renderPostPage(template, post, posts, siteBaseUrl);
    await fs.writeFile(pagePath, html, "utf8");
  }

  await fs.writeFile(path.join(BLOG_DIRECTORY, "feed.xml"), renderRssFeed(posts, siteBaseUrl), "utf8");
  await fs.writeFile(SITEMAP_FILE, renderSitemap(posts, siteBaseUrl), "utf8");
  execFileSync(process.execPath, [path.join(__dirname, "syncSiteShell.js")], { stdio: "inherit" });
  console.log(`Generated ${posts.length} blog pages, RSS feed, and sitemap.`);
};

buildBlog().catch((error) => {
  console.error("Failed to build blog pages:", error);
  process.exitCode = 1;
});
