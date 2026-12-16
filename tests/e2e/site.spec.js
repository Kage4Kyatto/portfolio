// Updated 2026-07-07
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;

const ADMIN_TEST_USER = process.env.ADMIN_USER || "e2e-admin";
const ADMIN_TEST_PASS = process.env.ADMIN_PASS || "e2e-password";
const LOCALE_LABELS = {
  en: "English",
  nl: "Nederlands",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  pt: "Português"
};
const ACCESSIBILITY_ROUTES = [
  "/index.html",
  "/about.html",
  "/my-page",
  "/projects.html",
  "/services.html",
  "/contact.html",
  "/updates.html",
  "/privacy.html",
  "/blog/",
  "/blog/how-i-built-this-portfolio/",
  "/blog/privacy-first-contact-forms/",
  "/blog/sitemaps-and-rss-discovery/",
  "/project-portfolio-platform.html",
  "/project-testing-assignment.html"
];
const SITE_DATE_ROUTES = [
  "/index.html",
  "/about.html",
  "/projects.html",
  "/services.html",
  "/contact.html",
  "/admin.html",
  "/my-page.html",
  "/privacy.html",
  "/updates.html",
  "/project-portfolio-platform.html",
  "/project-testing-assignment.html",
  "/404.html",
  "/500.html",
  "/blog/index.html"
];
const TEST_COMMIT_STORAGE_KEY = "portfolio.test.commit-feed";

const selectLocale = async (page, locale) => {
  await page.locator(".site-header").hover();
  await page.locator(".lang-toggle__button").click();
  await page.locator(`.lang-toggle__option[data-locale="${locale}"]`).click();
};

const mockLatestCommits = (page, commits = []) => page.addInitScript(
  ({ storageKey, mockCommits }) => localStorage.setItem(storageKey, JSON.stringify(mockCommits)),
  { storageKey: TEST_COMMIT_STORAGE_KEY, mockCommits: commits }
);

const setupAnalyticsPage = async (page) => {
  await page.route("**/analytics-test", (route) => route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><html lang="en"><body>
      <select id="analytics-range"><option value="30d">30 days</option><option value="7d">7 days</option></select>
      <select id="analytics-filter"><option value="">All</option><option value="unread">Unread</option></select>
      <div id="analytics-container"></div>
    </body></html>`
  }));
  await page.goto("/analytics-test");
  await page.evaluate(() => {
    localStorage.setItem("portfolio.locale", "en");
    window.escapeHtml = (value) => String(value);
    window.analyticsRequests = [];
    window.fetch = (url) => new Promise((resolve) => {
      if (String(url).startsWith("/assets/i18n/")) {
        window.resolveAnalyticsLocale = () => resolve({
          ok: true,
          json: async () => ({ analytics_login_required: "Login required" })
        });
      } else {
        window.analyticsRequests.push((total) => resolve({
          ok: true,
          json: async () => ({
            success: true,
            analytics: {
              total,
              unread: 0,
              avgMessagesPerDay: 0,
              timeRange: "test",
              dailyTotals: {},
              sourceBreakdown: {}
            }
          })
        }));
      }
    });
  });
  await page.addScriptTag({ url: "/assets/js/pages/analytics.js" });
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript((storageKey) => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, options) => {
      if (String(input).startsWith("https://api.github.com/repos/Kage4Kyatto/portfolio/commits")) {
        if (localStorage.getItem("portfolio.test.commit-feed-error") === "true") {
          return Promise.reject(new Error("GitHub unavailable"));
        }
        return Promise.resolve(new Response(localStorage.getItem(storageKey) || "[]", {
          status: 200,
          headers: { "content-type": "application/json" }
        }));
      }
      return originalFetch(input, options);
    };
  }, TEST_COMMIT_STORAGE_KEY);
});

test("analytics keeps loaded data when translations finish late and updates the logged-out language", async ({ page }) => {
  await setupAnalyticsPage(page);
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("admin:session-changed", { detail: { authenticated: true } }));
    window.analyticsRequests[0](3);
  });
  await expect(page.locator('[data-metric="total"]')).toHaveText("3");
  await page.evaluate(async () => {
    window.resolveAnalyticsLocale();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(page.locator('[data-metric="total"]')).toHaveText("3");

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("admin:session-changed", { detail: { authenticated: false } }));
    window.dispatchEvent(new CustomEvent("portfolio:locale-changed", {
      detail: { locale: "nl", dictionary: { analytics_login_required: "Log eerst in" } }
    }));
  });
  await expect(page.locator("#analytics-container")).toContainText("Log eerst in");
});

test("analytics does not replace a newer language with a late translation response", async ({ page }) => {
  await setupAnalyticsPage(page);
  await page.evaluate(async () => {
    window.dispatchEvent(new CustomEvent("portfolio:locale-changed", {
      detail: { locale: "nl", dictionary: { analytics_login_required: "Log eerst in" } }
    }));
    window.resolveAnalyticsLocale();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(page.locator("#analytics-container")).toContainText("Log eerst in");
});

test("analytics ignores older responses and responses arriving after logout", async ({ page }) => {
  await setupAnalyticsPage(page);
  await page.evaluate(() => {
    window.resolveAnalyticsLocale();
    window.dispatchEvent(new CustomEvent("admin:session-changed", { detail: { authenticated: true } }));
  });
  await page.locator("#analytics-range").selectOption("7d");
  await page.evaluate(() => window.analyticsRequests[1](7));
  await expect(page.locator('[data-metric="total"]')).toHaveText("7");
  await page.evaluate(async () => {
    window.analyticsRequests[0](30);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(page.locator('[data-metric="total"]')).toHaveText("7");

  await page.locator("#analytics-filter").selectOption("unread");
  await page.evaluate(async () => {
    window.dispatchEvent(new CustomEvent("admin:session-changed", { detail: { authenticated: false } }));
    window.analyticsRequests[2](99);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(page.locator("#analytics-container")).toContainText("Login required");
  await expect(page.locator('[data-metric="total"]')).toHaveCount(0);
});

test("home page loads and nav works", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page).toHaveTitle(/Portfolio/i);
  await expect(page.locator("main")).toBeVisible();
});

test("about portrait loads the optimized WebP asset", async ({ page }) => {
  await page.goto("/about.html");

  const portrait = page.locator(".about-photo");
  await portrait.scrollIntoViewIfNeeded();
  await expect(portrait).toHaveJSProperty("naturalWidth", 720);
  await expect(portrait).toHaveJSProperty("naturalHeight", 960);
  await expect.poll(() => portrait.evaluate((image) => image.currentSrc))
    .toContain("soeraj-balak.webp");
});

test("about introduction excludes Go in every supported language", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("portfolio.locale", "en"));
  await page.goto("/about.html");

  await expect(page.locator('meta[name="description"]')).not.toHaveAttribute("content", /\bGo\b/);
  for (const locale of Object.keys(LOCALE_LABELS)) {
    if (locale !== "en") {
      await selectLocale(page, locale);
    }
    await expect(page.locator(".lang-toggle__button")).toHaveText(LOCALE_LABELS[locale]);
    const translatedLead = require(`../../public/assets/i18n/${locale}.json`).about_lead;
    await expect(page.locator('[data-i18n="about_lead"]')).toHaveText(translatedLead);
    await expect(page.locator('[data-i18n="about_lead"]')).not.toContainText(/\bGo\b/);
  }
});

test("personal hub displays the owner's name clearly", async ({ page }) => {
  await page.goto("/my-page");

  await expect(page.getByRole("heading", { level: 1, name: "Soeraj" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Portrait of Soeraj Balak" })).toHaveJSProperty("naturalWidth", 720);
  await expect(page.locator(".my-page-interests article")).toHaveCount(3);
  await expect(page.locator('[data-i18n="my_card2_title"]')).toBeVisible();
  await expect(page.locator('[data-i18n="my_card3_title"]')).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "GitHub", exact: true })).toHaveCount(1);
  await expect(page.locator(".site-header a[href='https://github.com/Kage4Kyatto']")).toHaveCount(1);
  await expect(page.locator(".site-header a[href='https://guns.lol/shadow4cat']")).toHaveCount(1);
});

test("personal hub keeps its interests translated in every language", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("portfolio.locale", "en"));
  await page.goto("/my-page");

  for (const locale of Object.keys(LOCALE_LABELS)) {
    if (locale !== "en") {
      await selectLocale(page, locale);
    }
    const dictionary = require(`../../public/assets/i18n/${locale}.json`);
    await expect(page.locator('[data-i18n="my_hobby1_desc"]')).toHaveText(dictionary.my_hobby1_desc);
    await expect(page.locator('[data-i18n="my_card2_title"]')).toHaveText(dictionary.my_card2_title);
  }
});

test("personal hub fits narrow and wide screens without horizontal overflow", async ({ page }) => {
  await page.goto("/my-page");

  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".my-page-portrait")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("language toggle changes locale label", async ({ page }) => {
  await page.goto("/index.html");

  const selector = page.locator(".lang-toggle__button");
  await expect(selector).toHaveText(LOCALE_LABELS.en);
  await selectLocale(page, "nl");
  await expect(selector).toHaveText(LOCALE_LABELS.nl);
});

test("mobile navigation and language options remain accessible on a short screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 450 });
  await page.goto("/about.html");

  const menuButton = page.getByRole("button", { name: "Menu" });
  const menu = page.locator(".nav-links");
  await menuButton.click();
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  const menuBounds = await menu.boundingBox();
  expect(menuBounds.y + menuBounds.height).toBeLessThanOrEqual(450);

  const languageButton = page.locator(".lang-toggle__button");
  await languageButton.scrollIntoViewIfNeeded();
  await languageButton.click();
  const dutchOption = page.locator('.lang-toggle__option[data-locale="nl"]');
  await dutchOption.scrollIntoViewIfNeeded();
  await dutchOption.click();
  await expect(languageButton).toHaveText(LOCALE_LABELS.nl);

  await page.keyboard.press("Escape");
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  await expect(menuButton).toBeFocused();
});

test("tablet navigation remains usable at the desktop transition", async ({ page }) => {
  for (const width of [901, 1024, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/about.html");
    const menuButton = page.getByRole("button", { name: "Menu" });
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await expect(menuButton).toHaveAttribute("aria-expanded", "true");
    await page.locator('.nav-links a[href="/projects.html"]').click();
    await expect(page).toHaveURL(/projects\.html$/);
  }
});

test("language toggle remains stable after rapid repeated clicks", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("portfolio.locale", "en");
  });

  await page.goto("/index.html");

  const selector = page.locator(".lang-toggle__button");
  await expect(selector).toHaveText(LOCALE_LABELS.en);

  await selectLocale(page, "nl");
  await expect(selector).toHaveText(LOCALE_LABELS.nl);

  await selectLocale(page, "de");
  await expect(selector).toHaveText(LOCALE_LABELS.de);

  await selectLocale(page, "en");
  await expect(selector).toHaveText(LOCALE_LABELS.en);
});

test("updates page lists December changes and localizes the latest entry", async ({ page }) => {
  await mockLatestCommits(page);
  await page.addInitScript(() => {
    localStorage.setItem("portfolio.locale", "en");
  });
  await page.goto("/updates.html");

  const updates = page.locator('[aria-label="Recent change log"]');
  await expect(updates.locator('time[datetime="2026-12-10"]')).toHaveCount(5);

  const latestTitle = updates.locator("article").first().locator("h3");
  await expect(latestTitle).toHaveText("Pages load faster and interactions respond sooner");
  await selectLocale(page, "nl");
  await expect(latestTitle).toHaveText("Pagina's laden sneller en reageren vlotter");
});

test("updates page displays the latest commits from GitHub", async ({ page }) => {
  await mockLatestCommits(page, [{
    sha: "1234567890abcdef1234567890abcdef12345678",
    commit: {
      message: "Automatic commit feed test\n\nAdditional details",
      author: { date: "2026-12-08T12:00:00Z" },
      committer: { date: "2026-12-09T12:00:00Z" }
    }
  }]);
  await page.addInitScript(() => {
    localStorage.setItem("portfolio.locale", "en");
  });

  await page.goto("/updates.html");

  const commitLink = page.locator("#recent-commits").getByRole("link", {
    name: "Automatic commit feed test"
  });
  await expect(commitLink).toBeVisible();
  await expect(commitLink).toHaveAttribute(
    "href",
    "https://github.com/Kage4Kyatto/portfolio/commit/1234567890abcdef1234567890abcdef12345678"
  );
  await expect(page.locator("#recent-commits time")).toHaveAttribute("datetime", "2026-12-09T12:00:00Z");
  const latestDate = page.locator("#latest-commit-date");
  await expect(latestDate).toHaveText("Updated December 9, 2026");
  await expect(page.locator('meta[name="last-updated"]')).toHaveAttribute("content", "2026-12-09");

  await selectLocale(page, "nl");
  await expect(latestDate).toHaveText("Bijgewerkt 9 december 2026");
});

test("updates page revalidates a fresh cached feed on entry", async ({ page }) => {
  await mockLatestCommits(page, [{
    sha: "abcdefabcdefabcdefabcdefabcdefabcdefabcd",
    commit: {
      message: "Newly pushed commit",
      committer: { date: "2026-12-10T13:00:00Z" }
    }
  }]);
  await page.addInitScript(() => {
    localStorage.setItem("portfolio.commit-feed.v1", JSON.stringify({
      cachedAt: Date.now(),
      commits: [{
        sha: "1234567812345678123456781234567812345678",
        title: "Previously cached commit",
        date: "2026-12-09T12:00:00Z"
      }]
    }));
  });
  await page.goto("/updates.html");

  await expect(page.locator("#recent-commits").getByRole("link", {
    name: "Newly pushed commit"
  })).toBeVisible();
  await expect(page.locator("#recent-commits").getByRole("link", {
    name: "Previously cached commit"
  })).toHaveCount(0);
});

test("updates page marks saved commits as stale when GitHub is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("portfolio.locale", "en");
    localStorage.setItem("portfolio.test.commit-feed-error", "true");
    localStorage.setItem("portfolio.commit-feed.v1", JSON.stringify({
      cachedAt: 1,
      commits: [{
        sha: "1234567812345678123456781234567812345678",
        title: "Previously cached commit",
        date: "2026-12-09T12:00:00Z"
      }]
    }));
  });
  await page.goto("/updates.html");

  await expect(page.locator("#recent-commits").getByRole("link", { name: "Previously cached commit" })).toBeVisible();
  await expect(page.locator("#recent-commits-status")).toContainText("Showing saved commits");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("portfolio.commit-feed.v1")).cachedAt)).toBe(1);
});

test("updates page shows an error when GitHub is unavailable without saved commits", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("portfolio.locale", "en");
    localStorage.setItem("portfolio.test.commit-feed-error", "true");
    localStorage.removeItem("portfolio.commit-feed.v1");
  });
  await page.goto("/updates.html");

  await expect(page.locator("#recent-commits-status")).toContainText("Couldn't load the latest commits.");
  await expect(page.locator("#recent-commits .card")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("portfolio.commit-feed.v1"))).toBeNull();
});

test("updates page automatically refreshes commits while open", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00Z") });
  await mockLatestCommits(page, [{
    sha: "1111111111111111111111111111111111111111",
    commit: {
      message: "First commit",
      committer: { date: "2026-12-09T12:00:00Z" }
    }
  }]);
  await page.goto("/updates.html");

  const commits = page.locator("#recent-commits");
  await expect(commits.getByRole("link", { name: "First commit" })).toBeVisible();
  await page.evaluate(({ storageKey, entries }) => {
    localStorage.setItem(storageKey, JSON.stringify(entries));
  }, {
    storageKey: TEST_COMMIT_STORAGE_KEY,
    entries: [{
      sha: "2222222222222222222222222222222222222222",
      commit: {
        message: "Commit added while page was open",
        committer: { date: "2026-12-10T13:00:00Z" }
      }
    }]
  });

  await page.clock.fastForward(5 * 60 * 1000);
  await expect(commits.getByRole("link", { name: "Commit added while page was open" })).toBeVisible();
  await expect(commits.getByRole("link", { name: "First commit" })).toHaveCount(0);
});

test("footer privacy and transparency section links to visitor resources", async ({ page }) => {
  await page.goto("/updates.html");

  const section = page.locator(".footer-block").filter({
    has: page.getByRole("heading", { name: "Privacy & Transparency" })
  });
  await expect(section).toHaveCount(1);
  await expect(section.getByRole("link", { name: "Privacy Information" }))
    .toHaveAttribute("href", "/privacy.html");
  await expect(section.getByRole("link", { name: "Source Code" }))
    .toHaveAttribute("href", "https://github.com/Kage4Kyatto/portfolio");
  await expect(section.getByRole("link", { name: "Sitemap" }))
    .toHaveAttribute("href", "/sitemap.xml");
  await expect(section.getByRole("link", { name: /robots/i })).toHaveCount(0);
});

test("privacy page explains data handling and provides a contact link", async ({ page }) => {
  await page.goto("/privacy.html");

  await expect(page.getByRole("heading", { level: 1, name: "Privacy information" })).toBeVisible();
  await expect(page.getByText(/name, email address, subject, and message/i)).toBeVisible();
  await expect(page.getByText(/latest 1,000 events/i)).toBeVisible();
  await expect(page.getByText(/does not use advertising cookies/i)).toBeVisible();
  await expect(page.getByRole("link", { name: /contact page/i })).toHaveAttribute("href", "/contact.html");
});

test("blog index supports featured articles, search, and category filters", async ({ page }) => {
  await page.goto("/blog/");

  await expect(page.getByRole("heading", { name: "How I Built This Portfolio to Stay in Sync" })).toBeVisible();
  await expect(page.locator(".blog-post-card")).toHaveCount(4);
  await expect(page.locator("#blog-results-summary")).toHaveText("5 articles");
  await expect(page.getByRole("link", { name: /subscribe via rss/i })).toHaveAttribute("href", "/blog/feed.xml");

  await page.getByRole("searchbox", { name: "Search articles" }).fill("idempotency");
  await expect(page.locator(".blog-post-card")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Making a Contact Form More Reliable" })).toBeVisible();

  await page.getByRole("searchbox", { name: "Search articles" }).fill("");
  await page.getByLabel("Category").selectOption("Testing");
  await expect(page.locator(".blog-post-card")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "What Testing Taught Me About Building for the Web" })).toBeVisible();

  await page.getByLabel("Category").selectOption("Publishing");
  await expect(page.getByRole("link", { name: "Sitemaps and RSS: Two Paths to New Content" })).toBeVisible();
});

test("blog keeps its error message when translations load late or the filters change", async ({ page }) => {
  let releaseTranslations;
  const translationsReady = new Promise((resolve) => { releaseTranslations = resolve; });
  await page.addInitScript(() => localStorage.setItem("portfolio.locale", "en"));
  await page.route("**/assets/i18n/en.json", async (route) => {
    await translationsReady;
    await route.continue();
  });
  await page.route("**/api/blog/posts?*", (route) => route.fulfill({ status: 503 }));
  await page.route("**/blog/blog-posts.json", (route) => route.fulfill({ status: 503 }));

  await page.goto("/blog/", { waitUntil: "domcontentloaded" });
  const error = page.locator("#blog-posts .blog-state-error");
  await expect(error).toContainText("Articles could not be loaded.");
  const translationResponse = page.waitForResponse("**/assets/i18n/en.json");
  releaseTranslations();
  await translationResponse;
  await page.waitForFunction(() => Boolean(window.portfolioLocaleData?.dictionary?.blog_error));
  await page.getByRole("searchbox", { name: "Search articles" }).fill("test");
  await expect(error).toContainText("Articles could not be loaded.");
  await expect(page.locator("#blog-results-summary")).toBeEmpty();

  await selectLocale(page, "nl");
  await expect(error).toContainText("Artikelen konden niet worden geladen.");
});

test("blog keeps its loading state when filters change before posts arrive", async ({ page }) => {
  let releasePosts;
  const postsReady = new Promise((resolve) => { releasePosts = resolve; });
  await page.route("**/api/blog/posts?*", async (route) => {
    await postsReady;
    await route.fulfill({ json: { success: true, posts: [], total: 0 } });
  });

  await page.goto("/blog/", { waitUntil: "domcontentloaded" });
  await page.getByRole("searchbox", { name: "Search articles" }).fill("test");
  await expect(page.locator("#blog-posts")).toContainText("Loading articles");
  await expect(page.locator("#blog-results-summary")).toBeEmpty();
  releasePosts();
  await expect(page.locator("#blog-posts")).toContainText("No articles have been published yet.");
});

test("blog search and categories include articles beyond the first API page", async ({ page }) => {
  const posts = Array.from({ length: 53 }, (_, index) => ({
    slug: `article-${index}`,
    title: `Article ${index}`,
    category: index === 52 ? "Older topic" : "General",
    published_date: "2026-12-10T12:00:00Z",
    featured: index === 52
  }));
  const offsets = [];
  await page.route("**/api/blog/posts?*", async (route) => {
    const url = new URL(route.request().url());
    const offset = Number(url.searchParams.get("offset"));
    const limit = Number(url.searchParams.get("limit"));
    offsets.push(offset);
    await route.fulfill({ json: { success: true, posts: posts.slice(offset, offset + limit), total: posts.length } });
  });

  await page.goto("/blog/");
  await expect(page.getByRole("heading", { name: "Article 52", exact: true })).toBeVisible();
  await expect(page.locator("#blog-results-summary")).toHaveText("53 articles");
  expect(offsets).toEqual([0, 50]);

  await page.getByLabel("Category").selectOption("Older topic");
  await expect(page.locator(".blog-post-card")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Article 52", exact: true })).toBeVisible();
});

test("blog falls back to static data if an API page is incomplete", async ({ page }) => {
  const offsets = [];
  await page.route("**/api/blog/posts?*", async (route) => {
    const offset = Number(new URL(route.request().url()).searchParams.get("offset"));
    offsets.push(offset);
    const posts = offset === 0 ? [{ slug: "incomplete", title: "Incomplete" }] : [];
    await route.fulfill({ json: { success: true, posts, total: 2 } });
  });

  await page.goto("/blog/");
  await expect(page.getByRole("heading", { name: "How I Built This Portfolio to Stay in Sync" })).toBeVisible();
  await expect(page.locator("#blog-results-summary")).toHaveText("5 articles");
  expect(offsets).toEqual([0, 1]);
});

test("blog shows a featured-only article without an empty-state message", async ({ page }) => {
  await page.route("**/api/blog/posts?*", async (route) => {
    await route.fulfill({ json: { success: true, total: 1, posts: [{
      slug: "featured",
      title: "Featured",
      category: "General",
      published_date: "2026-12-10T12:00:00Z",
      featured: true
    }] } });
  });

  await page.goto("/blog/");
  await expect(page.getByRole("heading", { name: "Featured", exact: true })).toBeVisible();
  await expect(page.locator("#blog-results-summary")).toHaveText("1 article");
  await expect(page.locator("#blog-posts")).toBeEmpty();
});

test("blog articles have readable pages, a table of contents, and related links", async ({ page }) => {
  await page.goto("/blog/how-i-built-this-portfolio/");

  await expect(page.getByRole("heading", { level: 1, name: "How I Built This Portfolio to Stay in Sync" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Blog" })).toHaveAttribute("href", "/blog/");
  await expect(page.locator(".blog-toc a")).toHaveCount(4);
  await expect(page.locator(".blog-article-content pre code")).toContainText("fetch(commitsUrl");
  await expect(page.locator(".blog-related-card")).toHaveCount(2);
  await expect(page.locator("head link[rel='alternate'][type='application/rss+xml']")).toHaveAttribute("href", "/blog/feed.xml");
});

test("all site pages use the latest commit date", async ({ page }) => {
  await mockLatestCommits(page, [{
    sha: "abcdef0123456789abcdef0123456789abcdef01",
    commit: {
      message: "Site-wide date test",
      committer: { date: "2026-12-09T12:00:00Z" }
    }
  }]);

  for (const route of SITE_DATE_ROUTES) {
    await page.goto(route);
    await expect(page.locator(".page-update-note")).toHaveText("Updated December 9, 2026");
    await expect(page.locator('meta[name="last-updated"]')).toHaveAttribute("content", "2026-12-09");
  }
});

test("project detail pages provide a visible link back to Projects", async ({ page }) => {
  for (const [route, translationKey] of [
    ["/project-portfolio-platform.html", "p1_links_back"],
    ["/project-testing-assignment.html", "p2_links_back"]
  ]) {
    await page.goto(route);
    const backLink = page.locator("nav.project-back-nav a.project-back-link");
    await expect(backLink).toBeVisible();
    await expect(backLink.locator(`[data-i18n="${translationKey}"]`)).toHaveText("Back to Projects");
    await expect(backLink).toHaveAttribute("href", "/projects.html");
    await expect(backLink).toHaveCSS("background-image", /linear-gradient/);
    await backLink.click();
    await expect(page).toHaveURL(/\/projects\.html$/);
  }
});

test("home splash plays once on each home-page visit", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/index.html");

  const splash = page.locator(".home-splash");
  const expectSinglePlayback = async () => {
    const iterationCounts = await splash.evaluate((element) => ({
      overlay: getComputedStyle(element).animationIterationCount,
      sweep: getComputedStyle(element, "::after").animationIterationCount,
      ring: getComputedStyle(element.querySelector(".home-splash__frame"), "::before").animationIterationCount,
      wave: getComputedStyle(element.querySelector(".home-splash__frame"), "::after").animationIterationCount,
      mark: getComputedStyle(element.querySelector(".home-splash__mark")).animationIterationCount
    }));
    expect(iterationCounts).toEqual({
      overlay: "1",
      sweep: "1",
      ring: "1",
      wave: "1",
      mark: "1"
    });
  };

  await expect(splash).toBeVisible();
  await expectSinglePlayback();
  const selector = page.locator(".lang-toggle__button");
  await expect(selector).toBeVisible({ timeout: 2200 });
  await selector.click();
  await expect(selector).toHaveAttribute("aria-expanded", "true");
  await expect.poll(() =>
    page.evaluate(() => document.body.classList.contains("splash-complete"))
  ).toBe(true);

  await page.goto("/about.html");
  await page.goBack();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expect(splash).toBeVisible();
  await expectSinglePlayback();
  await expect(page.locator(".lang-toggle__button")).toBeVisible({ timeout: 2200 });
});

test("desktop navigation is visible without hover", async ({ page }) => {
  for (const width of [1101, 1200, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/about.html");
    await page.mouse.move(500, 500);
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Projects" })).toBeVisible();
    const overlaps = await page.evaluate(() => {
      const logo = document.querySelector(".logo").getBoundingClientRect();
      const links = document.querySelector(".nav-links").getBoundingClientRect();
      return links.left < logo.right;
    });
    expect(overlaps, `navigation overlaps the logo at ${width}px`).toBe(false);
  }
});

test("featured projects link to their available project pages", async ({ page }) => {
  await page.goto("/index.html");
  await page.getByRole("link", { name: "Responsive UI Experiments" }).click();
  await expect(page).toHaveURL(/projects\.html#ui-experiments$/);
  const project = page.locator("#ui-experiments");
  await expect(project.getByRole("link", { name: "Live Demo" })).toHaveAttribute("href", "/index.html");
  await expect(project.getByRole("link", { name: "GitHub Repo" })).toHaveAttribute("href", "https://github.com/Kage4Kyatto/portfolio");
});

test("404 route shows not found page", async ({ page }) => {
  await page.goto("/not-a-real-page");
  await expect(page.getByRole("heading", { name: /page not found/i })).toBeVisible();
});

test("contact form submits validation errors", async ({ page }) => {
  await page.goto("/contact.html");
  await page.getByRole("button", { name: /submit/i }).click();
  await expect(page.locator("#name")).toBeFocused();
});

test("contact form submits successfully", async ({ page }) => {
  await page.goto("/contact.html");
  await page.locator("#name").fill("Zoë O’Connor");
  await page.locator("#email").fill("playwright@example.com");
  await page.locator("#subject").fill("E2E smoke test");
  await page.locator("#message").fill("Testing the contact submit flow.");
  await page.getByRole("button", { name: /submit/i }).click();
  await expect(page.locator("#form-notice")).toContainText(/thanks|sent/i);
});

for (const response of [
  { contentType: "text/html", body: "<html>Not an API response</html>" },
  { contentType: "application/json", body: '{"success":false}' }
]) {
  test(`contact form rejects an invalid successful ${response.contentType} response`, async ({ page }) => {
    let fallbackRequests = 0;
    await page.route("**/api/contact", (route) => route.fulfill({ status: 200, ...response }));
    await page.route("**/api/contact.php", (route) => {
      fallbackRequests += 1;
      return route.fulfill({ json: { success: true } });
    });
    await page.goto("/contact.html");
    await page.locator("#name").fill("Zoë O’Connor");
    await page.locator("#email").fill("test@example.com");
    await page.locator("#subject").fill("Test");
    await page.locator("#message").fill("Test message");
    await page.locator("#contact-submit").click();
    await expect(page.locator("#form-notice")).toContainText("invalid response");
    await expect(page.locator("#name")).toHaveValue("Zoë O’Connor");
    expect(fallbackRequests).toBe(0);
  });
}

test("contact form accepts international names and associates translated validation errors", async ({ page }) => {
  await page.route("**/api/contact", (route) => route.fulfill({ json: { success: true } }));
  await page.goto("/contact.html");
  await page.locator("#name").fill("Zoë O’Connor");
  await page.locator("#subject").fill("A");
  await page.locator("#message").focus();
  await expect(page.locator("#name")).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#subject")).toHaveAttribute("aria-describedby", "subject-error");
  await expect(page.locator("#subject-error")).toContainText("Subject must");
  await selectLocale(page, "nl");
  await expect(page.locator("#subject-error")).toContainText("onderwerp");
  await page.locator("#subject").fill("Test");
  await expect(page.locator("#subject")).not.toHaveAttribute("aria-describedby");
  await page.locator("#email").fill("test@example.com");
  await page.locator("#message").fill("Test message");
  await page.locator("#contact-submit").click();
  await expect(page.locator("#form-notice")).toContainText("Je bericht is verzonden");
});

test("core public pages have no serious accessibility violations", async ({ page }) => {
  await mockLatestCommits(page);
  for (const route of ACCESSIBILITY_ROUTES) {
    await page.goto(route);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    expect(results.violations, `Accessibility violations on ${route}`).toEqual([]);
  }
});

test("admin dashboard loads queue, audit, and performance panels", async ({ page, request }) => {
  await request.post("/api/contact", {
    data: {
      name: "Admin E2E",
      email: "admin-e2e@example.com",
      subject: "Admin coverage",
      message: "Creates data for admin dashboard e2e coverage."
    }
  });

  await page.goto("/admin.html");

  await page.locator("#admin-user").fill(ADMIN_TEST_USER);
  await page.locator("#admin-pass").fill(ADMIN_TEST_PASS);
  await page.locator("#admin-auth-form button[type='submit']").click();

  await expect.poll(async () => {
    const className = await page.locator("#admin-notice").getAttribute("class");
    const text = await page.locator("#admin-notice").innerText();
    return `${className || ""}:${text}`;
  }, { timeout: 15000 }).toMatch(/notice success:(Loaded|Geladen)/i);

  await expect(page.locator("#messages-section")).toBeVisible();
  await expect(page.locator("#messages-table")).toBeVisible({ timeout: 15000 });

  await page.click("#tab-analytics");

  await page.locator("#queue-refresh").click();
  await expect(page.locator("#queue-output")).not.toContainText("No queue data loaded yet.");

  await page.locator("#queue-pause").click();
  await expect(page.locator("#queue-output")).toContainText(/workerPaused|paused/i);

  await page.locator("#queue-resume").click();
  await expect(page.locator("#queue-output")).toContainText(/workerPaused|resumed/i);

  await page.locator("#audit-refresh").click();
  await expect(page.locator("#audit-output")).not.toContainText("No audit data loaded yet.");

  await expect(page.locator("#performance-output .audit-table")).toBeVisible();
  await page.locator("#summary-load").click();
  await expect(page.locator("#summary-output")).toContainText(/runtimeStatus|storage/i);
});

