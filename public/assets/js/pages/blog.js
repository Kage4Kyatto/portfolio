const blogPostsContainer = document.getElementById("blog-posts");
const blogFeaturedContainer = document.getElementById("blog-featured");
const blogSearchInput = document.getElementById("blog-search");
const blogCategorySelect = document.getElementById("blog-category");
const blogResultsSummary = document.getElementById("blog-results-summary");

const escapeBlogText = (value) => window.escapeHtml(String(value ?? ""));
const toSafeBlogUrl = (slug) => {
  const normalized = String(slug || "").trim();
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(normalized)
    ? `/blog/${encodeURIComponent(normalized)}/`
    : "/blog/";
};
const toSafeIsoDate = (value) => {
  const parsed = new Date(String(value || ""));
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
};

let localeState = window.portfolioLocaleData || {};
let activeLocale = localeState.locale || localStorage.getItem("portfolio.locale") || "en";
let translations = localeState.dictionary || {};
let allBlogPosts = [];
let blogLoadState = "loading";

const translate = (key, fallback) => translations[key] || fallback;

const formatDate = (value) => {
  const isoDate = toSafeIsoDate(value);
  if (!isoDate) {
    return "";
  }
  return new Date(isoDate).toLocaleDateString(activeLocale, {
    year: "numeric",
    month: "long",
    day: "numeric"
  });
};

const getReadTime = (post) => {
  const value = Number(post.readTimeMinutes);
  return Number.isFinite(value) && value > 0 ? Math.max(1, Math.floor(value)) : null;
};

const populateCategories = () => {
  if (!blogCategorySelect) {
    return;
  }

  const selectedCategory = blogCategorySelect.value;
  const categories = [...new Set(allBlogPosts.map((post) => String(post.category || "General")))]
    .sort((left, right) => left.localeCompare(right, activeLocale));
  const allCategoriesLabel = escapeBlogText(translate("blog_category_all", "All categories"));

  blogCategorySelect.innerHTML = `<option value="">${allCategoriesLabel}</option>${categories
    .map((category) => `<option value="${escapeBlogText(category)}">${escapeBlogText(category)}</option>`)
    .join("")}`;

  if (categories.includes(selectedCategory)) {
    blogCategorySelect.value = selectedCategory;
  }
};

const renderTags = (tags) => {
  const safeTags = Array.isArray(tags) ? tags : [];
  if (safeTags.length === 0) {
    return "";
  }
  return `<ul class="blog-tags" aria-label="Tags">${safeTags
    .map((tag) => `<li>${escapeBlogText(tag)}</li>`)
    .join("")}</ul>`;
};

const renderPostCard = (post) => {
  const postUrl = toSafeBlogUrl(post.slug);
  const publishedDate = toSafeIsoDate(post.published_date);
  const readTime = getReadTime(post);
  const readTimeLabel = translate("blog_read_time", "min read");

  return `
    <article class="blog-post-card" itemscope itemtype="https://schema.org/BlogPosting">
      <p class="blog-category" itemprop="articleSection">${escapeBlogText(post.category || "General")}</p>
      <h2 itemprop="headline"><a href="${postUrl}" itemprop="url">${escapeBlogText(post.title)}</a></h2>
      <p class="blog-meta">
        ${publishedDate ? `<time datetime="${escapeBlogText(publishedDate)}" itemprop="datePublished">${escapeBlogText(formatDate(publishedDate))}</time>` : ""}
        ${readTime !== null ? `<span>${readTime} ${escapeBlogText(readTimeLabel)}</span>` : ""}
      </p>
      ${renderTags(post.tags)}
      <p class="blog-excerpt" itemprop="description">${escapeBlogText(post.excerpt || post.description || "")}</p>
      <a href="${postUrl}" class="read-more">${escapeBlogText(translate("blog_read_more", "Read article"))}</a>
    </article>
  `;
};

const renderFeaturedPost = (post) => {
  if (!post || !blogFeaturedContainer) {
    if (blogFeaturedContainer) {
      blogFeaturedContainer.hidden = true;
      blogFeaturedContainer.innerHTML = "";
    }
    return;
  }

  const postUrl = toSafeBlogUrl(post.slug);
  const publishedDate = toSafeIsoDate(post.published_date);
  blogFeaturedContainer.hidden = false;
  blogFeaturedContainer.innerHTML = `
    <article class="blog-featured-card">
      <div>
        <p class="eyebrow">${escapeBlogText(translate("blog_featured_label", "Featured article"))}</p>
        <p class="blog-category">${escapeBlogText(post.category || "General")}</p>
        <h2><a href="${postUrl}">${escapeBlogText(post.title)}</a></h2>
        <p class="blog-excerpt">${escapeBlogText(post.excerpt || post.description || "")}</p>
        <p class="blog-meta">
          ${publishedDate ? `<time datetime="${escapeBlogText(publishedDate)}">${escapeBlogText(formatDate(publishedDate))}</time>` : ""}
          ${getReadTime(post) !== null ? `<span>${getReadTime(post)} ${escapeBlogText(translate("blog_read_time", "min read"))}</span>` : ""}
        </p>
        <a class="btn primary" href="${postUrl}">${escapeBlogText(translate("blog_read_more", "Read article"))}</a>
      </div>
    </article>
  `;
};

const renderBlogPosts = () => {
  if (!blogPostsContainer) {
    return;
  }

  if (blogLoadState !== "ready") {
    renderFeaturedPost(null);
    if (blogResultsSummary) {
      blogResultsSummary.textContent = "";
    }
    const isError = blogLoadState === "error";
    const message = isError
      ? translate("blog_error", "Articles could not be loaded. Please try again later.")
      : translate("blog_loading", "Loading articles...");
    blogPostsContainer.innerHTML = `<div class="blog-state"><p class="blog-state-text${isError ? " blog-state-error" : ""}">${escapeBlogText(message)}</p></div>`;
    return;
  }

  const searchTerm = String(blogSearchInput?.value || "").trim().toLocaleLowerCase(activeLocale);
  const selectedCategory = blogCategorySelect?.value || "";
  const isFiltering = Boolean(searchTerm || selectedCategory);
  const featuredPost = allBlogPosts.find((post) => post.featured === true);
  renderFeaturedPost(isFiltering ? null : featuredPost);

  const posts = allBlogPosts.filter((post) => {
    if (!isFiltering && featuredPost && post.slug === featuredPost.slug) {
      return false;
    }
    if (selectedCategory && post.category !== selectedCategory) {
      return false;
    }
    const searchText = [
      post.title,
      post.excerpt,
      post.description,
      post.category,
      ...(Array.isArray(post.tags) ? post.tags : [])
    ].join(" ").toLocaleLowerCase(activeLocale);
    return !searchTerm || searchText.includes(searchTerm);
  });

  if (blogResultsSummary) {
    const count = posts.length + (!isFiltering && featuredPost ? 1 : 0);
    const countLabel = count === 1
      ? translate("blog_results_count_one", "{count} article")
      : translate("blog_results_count", "{count} articles");
    blogResultsSummary.textContent = countLabel.replace("{count}", String(count));
  }

  if (posts.length === 0) {
    if (featuredPost && !isFiltering) {
      blogPostsContainer.innerHTML = "";
      return;
    }
    const message = allBlogPosts.length === 0
      ? translate("blog_empty", "No articles have been published yet.")
      : translate("blog_no_results", "No articles match those filters.");
    blogPostsContainer.innerHTML = `<p class="blog-state-text">${escapeBlogText(message)}</p>`;
    return;
  }

  blogPostsContainer.innerHTML = posts.map(renderPostCard).join("");
};

const fetchBlogPosts = async () => {
  let apiError;
  try {
    const posts = [];
    let total;
    do {
      const response = await fetch(`/api/blog/posts?limit=50&offset=${posts.length}`);
      if (!response.ok) {
        throw new Error(`Blog API returned HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!data.success || !Array.isArray(data.posts) || !Number.isSafeInteger(data.total) || data.total < 0) {
        throw new Error("Blog API returned an invalid response.");
      }
      total = data.total;
      if (data.posts.length === 0 && posts.length < total) {
        throw new Error("Blog API returned an incomplete list.");
      }
      posts.push(...data.posts);
    } while (posts.length < total);
    return posts;
  } catch (error) {
    apiError = error;
    console.warn("Unable to load blog posts from the API; trying static data.", error);
  }

  try {
    const response = await fetch("/blog/blog-posts.json");
    if (!response.ok) {
      throw new Error(`Static blog data returned HTTP ${response.status}`);
    }
    const posts = await response.json();
    if (!Array.isArray(posts)) {
      throw new Error("Static blog data is not an array.");
    }
    return posts.filter((post) => post && post.published === true);
  } catch (error) {
    throw new Error(`Unable to load blog posts: ${error.message}`, { cause: apiError });
  }
};

const loadBlogPosts = async () => {
  try {
    allBlogPosts = (await fetchBlogPosts())
      .filter((post) => post && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(String(post.slug || "")))
      .sort((left, right) => Date.parse(right.published_date) - Date.parse(left.published_date));
    blogLoadState = "ready";
    populateCategories();
    renderBlogPosts();
  } catch (error) {
    console.error(error);
    blogLoadState = "error";
    renderBlogPosts();
  }
};

const loadLocaleDictionary = async (locale) => {
  try {
    const response = await fetch(`/assets/i18n/${encodeURIComponent(locale)}.json`);
    if (!response.ok) {
      return;
    }
    const dictionary = await response.json();
    if (locale !== activeLocale) {
      return;
    }
    translations = dictionary;
    populateCategories();
    renderBlogPosts();
  } catch (error) {
    console.warn("Unable to load blog translations.", error);
  }
};

blogSearchInput?.addEventListener("input", renderBlogPosts);
blogCategorySelect?.addEventListener("change", renderBlogPosts);
window.addEventListener("portfolio:locale-changed", (event) => {
  localeState = event.detail || {};
  activeLocale = localeState.locale || activeLocale;
  translations = localeState.dictionary || translations;
  populateCategories();
  renderBlogPosts();
});

if (blogPostsContainer) {
  loadBlogPosts();
  if (!Object.keys(translations).length) {
    loadLocaleDictionary(activeLocale);
  }
}
