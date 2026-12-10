// Updated 2026-07-07
const express = require("express");
const {
  getPublishedBlogPosts,
  readBlogPostContent
} = require("../services/blogPosts");

const router = express.Router();

const toPublicBlogPost = (post) => {
  const publicPost = { ...post };
  delete publicPost.contentFile;
  delete publicPost.content;
  return publicPost;
};

/**
 * @swagger
 * /api/blog/posts:
 *   get:
 *     tags:
 *       - Blog
 *     summary: Get all blog posts
 *     description: Retrieve published blog posts sorted by date
 *     parameters:
 *       - name: limit
 *         in: query
 *         schema:
 *           type: integer
 *           default: 10
 *       - name: offset
 *         in: query
 *         schema:
 *           type: integer
 *           default: 0
 *     responses:
 *       200:
 *         description: Blog posts retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 posts:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       slug:
 *                         type: string
 *                       title:
 *                         type: string
 *                       excerpt:
 *                         type: string
 *                       category:
 *                         type: string
 *                       published_date:
 *                         type: string
 */
router.get("/posts", async (req, res) => {
  try {
    const posts = await getPublishedBlogPosts();
    const parsedLimit = Number.parseInt(String(req.query.limit || "10"), 10);
    const parsedOffset = Number.parseInt(String(req.query.offset || "0"), 10);
    const limit = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 10, 1), 50);
    const offset = Math.max(Number.isFinite(parsedOffset) ? parsedOffset : 0, 0);

    res.status(200).json({
      success: true,
      posts: posts.slice(offset, offset + limit).map(toPublicBlogPost),
      total: posts.length
    });
  } catch (error) {
    console.error("Failed to load published blog posts:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load blog posts"
    });
  }
});

/**
 * @swagger
 * /api/blog/posts/{slug}:
 *   get:
 *     tags:
 *       - Blog
 *     summary: Get a single blog post
 *     parameters:
 *       - name: slug
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Blog post found
 *       404:
 *         description: Blog post not found
 */
router.get("/posts/:slug", async (req, res) => {
  try {
    const posts = await getPublishedBlogPosts();
    const post = posts.find((publishedPost) => publishedPost.slug === req.params.slug);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Blog post not found"
      });
    }

    const content = await readBlogPostContent(post);
    res.status(200).json({
      success: true,
      post: {
        ...toPublicBlogPost(post),
        content
      }
    });
  } catch (error) {
    console.error("Failed to load blog post:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load blog post"
    });
  }
});

module.exports = router;

