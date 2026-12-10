const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const publicDirectory = path.resolve(__dirname, "../../public");
const templateDirectory = path.resolve(__dirname, "../../scripts/templates");

const normalizeLineEndings = (text) => text.replace(/\r\n/g, "\n");

const listHtmlFiles = (directory) =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return listHtmlFiles(entryPath);
    }
    return entry.isFile() && entry.name.endsWith(".html") ? [entryPath] : [];
  });

const removeBaseIndent = (markup) =>
  markup
    .replace(/\r\n/g, "\n")
    .split(/\r?\n/)
    .map((line) => line.replace(/^ {4}/, ""))
    .join("\n")
    .trim();

test("all public pages use the canonical shared header and footer", () => {
  const templates = {
    header: normalizeLineEndings(fs.readFileSync(path.join(templateDirectory, "site-header.html"), "utf8")).trim(),
    footer: normalizeLineEndings(fs.readFileSync(path.join(templateDirectory, "site-footer.html"), "utf8")).trim()
  };
  const pages = listHtmlFiles(publicDirectory);

  assert.ok(pages.length > 0, "expected public HTML pages");
  for (const pagePath of pages) {
    const html = fs.readFileSync(pagePath, "utf8");
    for (const [tagName, template] of Object.entries(templates)) {
      const className = `site-${tagName}`;
      const matches = html.match(new RegExp(
        `<${tagName}\\b(?=[^>]*\\bclass=["'][^"']*\\b${className}\\b[^"']*["'])[^>]*>[\\s\\S]*?<\\/${tagName}>`,
        "gi"
      )) || [];
      assert.equal(matches.length, 1, `${path.relative(publicDirectory, pagePath)} should have one ${tagName}`);
      assert.equal(removeBaseIndent(matches[0]), template, `${path.relative(publicDirectory, pagePath)} ${tagName} drifted`);
    }
  }
});
