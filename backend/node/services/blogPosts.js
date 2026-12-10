const fs = require("node:fs/promises");
const path = require("node:path");

const BLOG_DIRECTORY = path.join(__dirname, "../../../public/blog");
const BLOG_DATA_FILE = path.join(BLOG_DIRECTORY, "blog-posts.json");
const BLOG_CONTENT_DIRECTORY = path.join(BLOG_DIRECTORY, "posts");
const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const readBlogPosts = async () => {
  let contents;
  try {
    contents = await fs.readFile(BLOG_DATA_FILE, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }

  const posts = JSON.parse(contents);
  if (!Array.isArray(posts)) {
    throw new TypeError("Blog post data must be a JSON array.");
  }
  return posts;
};

const getPublishedBlogPosts = async () => {
  const posts = await readBlogPosts();
  const published = posts.filter((post) => post && post.published === true);

  for (const post of published) {
    if (!BLOG_SLUG_PATTERN.test(String(post.slug || ""))) {
      throw new TypeError(`Invalid published blog slug: ${String(post.slug || "(empty)")}`);
    }

    if (!post.title || !post.published_date || Number.isNaN(Date.parse(post.published_date))) {
      throw new TypeError(`Published blog post "${post.slug}" is missing valid metadata.`);
    }
  }

  return published.sort((left, right) => Date.parse(right.published_date) - Date.parse(left.published_date));
};

const readBlogPostContent = async (post) => {
  if (!post.contentFile) {
    return String(post.content || "");
  }

  const contentPath = path.resolve(BLOG_DIRECTORY, post.contentFile);
  const relativePath = path.relative(BLOG_CONTENT_DIRECTORY, contentPath);
  if (
    !post.contentFile.endsWith(".md") ||
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath)
  ) {
    throw new TypeError(`Invalid content file for blog post "${post.slug}".`);
  }

  return fs.readFile(contentPath, "utf8");
};

const getPublishedBlogPostsWithContent = async () => {
  const posts = await getPublishedBlogPosts();
  return Promise.all(posts.map(async (post) => ({
    ...post,
    content: await readBlogPostContent(post)
  })));
};

module.exports = {
  BLOG_SLUG_PATTERN,
  getPublishedBlogPosts,
  getPublishedBlogPostsWithContent,
  readBlogPostContent,
  readBlogPosts
};
