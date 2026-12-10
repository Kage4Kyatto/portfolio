const fs = require("node:fs");
const path = require("node:path");

const publicDirectory = path.resolve(__dirname, "../../public");
const templateDirectory = path.resolve(__dirname, "../templates");
const isCheck = process.argv.includes("--check");

const readTemplate = (name) =>
  fs.readFileSync(path.join(templateDirectory, `site-${name}.html`), "utf8").trim();

const indentMarkup = (markup, indentation) =>
  markup
    .split(/\r?\n/)
    .map((line) => `${indentation}${line}`)
    .join("\n");

const listHtmlFiles = (directory) =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return listHtmlFiles(entryPath);
    }

    return entry.isFile() && entry.name.endsWith(".html") ? [entryPath] : [];
  });

const replaceOrInsert = (html, tagName, template) => {
  const className = `site-${tagName}`;
  const componentPattern = new RegExp(
    `<${tagName}\\b(?=[^>]*\\bclass=["'][^"']*\\b${className}\\b[^"']*["'])[^>]*>[\\s\\S]*?<\\/${tagName}>`,
    "i"
  );
  const existingComponent = html.match(componentPattern);
  if (existingComponent) {
    const lineStart = html.lastIndexOf("\n", existingComponent.index) + 1;
    const componentEnd = existingComponent.index + existingComponent[0].length;
    return `${html.slice(0, lineStart)}${indentMarkup(template, "    ")}${html.slice(componentEnd)}`;
  }

  if (tagName === "header") {
    const mainTag = html.match(/<main\b/i);
    if (!mainTag) {
      throw new Error("Cannot add the shared header to a page without a main element.");
    }
    const lineStart = html.lastIndexOf("\n", mainTag.index) + 1;
    const indentation = html.slice(lineStart, mainTag.index);
    return `${html.slice(0, lineStart)}${indentMarkup(template, indentation)}\n\n${html.slice(lineStart)}`;
  }

  const mainCloseIndex = html.toLowerCase().indexOf("</main>");
  if (mainCloseIndex === -1) {
    throw new Error("Cannot add the shared footer to a page without a closing main element.");
  }
  const lineStart = html.lastIndexOf("\n", mainCloseIndex) + 1;
  const indentation = html.slice(lineStart, mainCloseIndex);
  const insertion = `\n\n${indentMarkup(template, indentation)}\n`;
  return `${html.slice(0, mainCloseIndex + "</main>".length)}${insertion}${html.slice(mainCloseIndex + "</main>".length)}`;
};

const headerTemplate = readTemplate("header");
const footerTemplate = readTemplate("footer");
const changedFiles = [];

for (const filePath of listHtmlFiles(publicDirectory)) {
  const original = fs.readFileSync(filePath, "utf8");
  const withHeader = replaceOrInsert(original, "header", headerTemplate);
  const synchronized = replaceOrInsert(withHeader, "footer", footerTemplate);

  if (synchronized === original) {
    continue;
  }

  const relativePath = path.relative(publicDirectory, filePath);
  changedFiles.push(relativePath);
  if (!isCheck) {
    fs.writeFileSync(filePath, synchronized);
  }
}

if (isCheck && changedFiles.length > 0) {
  console.error(`Shared header/footer differs in: ${changedFiles.join(", ")}`);
  process.exitCode = 1;
} else if (!isCheck) {
  console.log(`Synchronized shared header and footer on ${changedFiles.length} page(s).`);
}
