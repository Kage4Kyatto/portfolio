const test = require("node:test");
const assert = require("node:assert/strict");
const { renderMarkdown, renderRssFeed } = require("../../backend/node/services/blogContent");

test("renderMarkdown escapes raw HTML and unsafe links while creating a unique table of contents", () => {
  const { html, toc } = renderMarkdown([
    "## Repeated heading",
    "",
    "<img src=x onerror=alert(1)>",
    "",
    "[safe link](https://example.com) and [unsafe link](javascript:alert)",
    "",
    "## Repeated heading",
    "",
    "```html",
    "<script>alert(1)</script>",
    "```"
  ].join("\n"));

  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /href="https:\/\/example\.com"/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.match(html, /<h2 id="repeated-heading-2">Repeated heading<\/h2>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.deepEqual(toc.map(({ id }) => id), ["repeated-heading", "repeated-heading-2"]);
});

test("renderRssFeed escapes XML fields and keeps content safe inside CDATA", () => {
  const feed = renderRssFeed([{
    slug: "rss-test",
    title: 'A & "safe" title',
    excerpt: "An <article> summary",
    category: "Build & Test",
    published_date: "2026-12-10T12:00:00Z",
    content: "## Code\n\n```text\n]]>\n```"
  }], "https://example.com");

  assert.match(feed, /<title>A &amp; &quot;safe&quot; title<\/title>/);
  assert.match(feed, /<description>An &lt;article&gt; summary<\/description>/);
  assert.match(feed, /<category>Build &amp; Test<\/category>/);
  assert.match(feed, /<lastBuildDate>Thu, 10 Dec 2026 12:00:00 GMT<\/lastBuildDate>/);
  assert.match(feed, /https:\/\/example\.com\/blog\/rss-test\//);
  assert.match(feed, /\]\]&gt;/);
  assert.doesNotMatch(feed, /\]\]><!\[CDATA\[/);
});
