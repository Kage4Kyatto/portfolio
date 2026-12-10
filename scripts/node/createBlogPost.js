#!/usr/bin/env node

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { readBlogPosts } = require("../../backend/node/services/blogPosts");

const ROOT_DIRECTORY = path.resolve(__dirname, "../..");
const BLOG_DIRECTORY = path.join(ROOT_DIRECTORY, "public", "blog");
const BLOG_DATA_FILE = path.join(BLOG_DIRECTORY, "blog-posts.json");
const BLOG_CONTENT_DIRECTORY = path.join(BLOG_DIRECTORY, "posts");

const slugify = (text) => text
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9\s-]/g, "")
  .replace(/\s+/g, "-")
  .replace(/-+/g, "-")
  .replace(/^-|-$/g, "");

const parseOptions = (args) => {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    if (!args[index].startsWith("--")) {
      continue;
    }

    const key = args[index].slice(2);
    const value = args[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`Missing value for ${args[index]}`);
    }
    options[key] = value;
    index += 1;
  }
  return options;
};

const createBlogPost = async (args) => {
  const options = parseOptions(args);
  const title = String(options.title || "").trim();
  const excerpt = String(options.excerpt || "").trim();
  const category = String(options.category || "General").trim();

  if (!title || !excerpt) {
    throw new Error('Usage: npm run blog:new -- --title "Post title" --excerpt "Short summary" [--category "Build Notes"] [--tags "html,testing"]');
  }

  const slug = slugify(title);
  if (!slug) {
    throw new Error("The title must contain letters or numbers so it can form a URL slug.");
  }

  const posts = await readBlogPosts();
  if (posts.some((post) => post.slug === slug)) {
    throw new Error(`A blog post with slug "${slug}" already exists.`);
  }

  await fs.mkdir(BLOG_CONTENT_DIRECTORY, { recursive: true });
  const contentPath = path.join(BLOG_CONTENT_DIRECTORY, `${slug}.md`);
  try {
    await fs.access(contentPath);
    throw new Error(`A Markdown file already exists for "${slug}".`);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }

  const now = new Date().toISOString();
  const post = {
    id: crypto.randomUUID(),
    slug,
    title,
    excerpt,
    description: excerpt,
    category,
    tags: String(options.tags || "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    author: "Soeraj Balak",
    published_date: now,
    updated_date: now,
    published: false,
    featured: false,
    readTimeMinutes: 1,
    contentFile: `posts/${slug}.md`,
    related: [],
    links: []
  };
  const markdown = `## Overview\n\n${excerpt}\n\n## What I built\n\nWrite the main points of the article here.\n\n## What I learned\n\nAdd a practical takeaway for readers.\n`;

  await fs.writeFile(contentPath, markdown, "utf8");
  try {
    await fs.writeFile(BLOG_DATA_FILE, JSON.stringify([...posts, post], null, 2), "utf8");
  } catch (error) {
    await fs.unlink(contentPath);
    throw error;
  }

  console.log(`Created draft: ${slug}`);
  console.log(`  Content: public/blog/${post.contentFile}`);
  console.log("  To publish: set published to true in public/blog/blog-posts.json, then run npm run blog:build.");
};

createBlogPost(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
