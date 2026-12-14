const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;"
}[character]));

const escapeXml = (value) => escapeHtml(value);

const safeMarkdownUrl = (value) => {
  const url = String(value || "").trim();
  if (/^\/(?!\/)/.test(url) || /^#[a-z0-9_-]+$/i.test(url)) {
    return url;
  }

  try {
    const parsed = new URL(url);
    return ["http:", "https:", "mailto:"].includes(parsed.protocol) ? url : "";
  } catch {
    return "";
  }
};

const renderInlineMarkdown = (value) => {
  const tokens = [];
  const stash = (html) => {
    const index = tokens.push(html) - 1;
    return `\u0000${index}\u0000`;
  };

  let text = String(value || "");
  text = text.replace(/`([^`\n]+)`/g, (_match, code) =>
    stash(`<code>${escapeHtml(code)}</code>`));
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label, rawUrl) => {
    const url = safeMarkdownUrl(rawUrl);
    return url
      ? stash(`<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`)
      : label;
  });
  text = escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

  return text.replace(/\u0000(\d+)\u0000/g, (_match, index) => tokens[Number(index)] || "");
};

const slugifyHeading = (value) => String(value || "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "") || "section";

const renderMarkdown = (markdown) => {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const html = [];
  const toc = [];
  const slugCounts = new Map();
  const usedSlugs = new Set();
  let paragraph = [];
  let listType = "";
  let listItems = [];
  let codeLanguage = "";
  let codeLines = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${renderInlineMarkdown(paragraph.join(" "))}</p>`);
      paragraph = [];
    }
  };

  const flushList = () => {
    if (!listItems.length) {
      return;
    }
    html.push(`<${listType}>${listItems.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</${listType}>`);
    listItems = [];
    listType = "";
  };

  const flushText = () => {
    flushParagraph();
    flushList();
  };

  for (const line of lines) {
    const fence = line.match(/^```([a-z0-9+#.-]*)\s*$/i);
    if (fence) {
      flushText();
      if (codeLines) {
        const languageClass = codeLanguage ? ` class="language-${escapeHtml(codeLanguage)}"` : "";
        html.push(`<pre><code${languageClass}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        codeLines = null;
        codeLanguage = "";
      } else {
        codeLines = [];
        codeLanguage = /^[a-z0-9+#.-]*$/i.test(fence[1]) ? fence[1] : "";
      }
      continue;
    }

    if (codeLines) {
      codeLines.push(line);
      continue;
    }

    const heading = line.match(/^(#{2,3})\s+(.+?)\s*#*$/);
    if (heading) {
      flushText();
      const level = heading[1].length;
      const title = heading[2].trim();
      const baseId = slugifyHeading(title);
      let occurrence = (slugCounts.get(baseId) || 0) + 1;
      let id = occurrence === 1 ? baseId : `${baseId}-${occurrence}`;
      while (usedSlugs.has(id)) {
        occurrence += 1;
        id = `${baseId}-${occurrence}`;
      }
      slugCounts.set(baseId, occurrence);
      usedSlugs.add(id);
      toc.push({ id, level, title });
      html.push(`<h${level} id="${id}">${renderInlineMarkdown(title)}</h${level}>`);
      continue;
    }

    const unorderedItem = line.match(/^\s*[-*]\s+(.+)$/);
    const orderedItem = line.match(/^\s*\d+\.\s+(.+)$/);
    const listItem = unorderedItem || orderedItem;
    if (listItem) {
      flushParagraph();
      const nextListType = unorderedItem ? "ul" : "ol";
      if (listType && listType !== nextListType) {
        flushList();
      }
      listType = nextListType;
      listItems.push(listItem[1]);
      continue;
    }

    if (!line.trim()) {
      flushText();
      continue;
    }

    if (/^\s*---+\s*$/.test(line)) {
      flushText();
      html.push("<hr />");
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  if (codeLines) {
    const languageClass = codeLanguage ? ` class="language-${escapeHtml(codeLanguage)}"` : "";
    html.push(`<pre><code${languageClass}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }
  flushText();

  return { html: html.join("\n"), toc };
};

const renderRssFeed = (posts, baseUrl) => {
  const siteUrl = String(baseUrl || "").replace(/\/+$/, "");
  const feedUrl = `${siteUrl}/blog/feed.xml`;
  const channelUrl = `${siteUrl}/blog/`;
  const lastBuildDate = posts.reduce((latest, post) => {
    const date = new Date(post.updated_date || post.published_date);
    return !Number.isNaN(date.getTime()) && (!latest || date > latest) ? date : latest;
  }, null) || new Date();
  const items = posts.map((post) => {
    const link = `${siteUrl}/blog/${encodeURIComponent(post.slug)}/`;
    const publishedDate = new Date(post.published_date);
    const body = renderMarkdown(post.content).html.replace(/]]>/g, "]]]]><![CDATA[>");

    return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${publishedDate.toUTCString()}</pubDate>
      <category>${escapeXml(post.category || "General")}</category>
      <description>${escapeXml(post.excerpt || post.description || "")}</description>
      <content:encoded><![CDATA[${body}]]></content:encoded>
    </item>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>Soeraj Balak - Web Development Blog</title>
    <link>${escapeXml(channelUrl)}</link>
    <description>Build notes, testing lessons, and practical web development articles.</description>
    <language>en</language>
    <lastBuildDate>${lastBuildDate.toUTCString()}</lastBuildDate>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
};

module.exports = {
  escapeHtml,
  renderMarkdown,
  renderRssFeed,
  safeMarkdownUrl,
  slugifyHeading
};
