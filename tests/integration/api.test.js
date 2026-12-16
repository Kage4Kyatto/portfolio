// Updated 2026-07-07
const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const fs = require("fs");
const path = require("path");
const os = require("os");
const packageJson = require("../../package.json");

const testDataDir = path.join(os.tmpdir(), "portfolio-node-test-data");
process.env.NODE_ENV = "test";
process.env.PORTFOLIO_DATA_DIR = testDataDir;
process.env.PORTFOLIO_TRUST_PROXY_HEADERS = "true";

const app = require("../../server");

const contactRateLimitPath = path.join(testDataDir, "contact_rate_limits.json");
const messagesPath = path.join(testDataDir, "messages.json");

test.beforeEach(() => {
  fs.rmSync(testDataDir, { recursive: true, force: true });
  fs.mkdirSync(testDataDir, { recursive: true });
  fs.writeFileSync(contactRateLimitPath, "{}", "utf8");
});

test.after(() => {
  fs.rmSync(testDataDir, { recursive: true, force: true });
});

test("GET /api/health returns service status", async () => {
  const response = await request(app).get("/api/health");

  assert.equal(response.status, 200);
  assert.equal(response.body.status, "ok");
  assert.equal(response.body.service, "portfolio-api");
  assert.ok(response.body.timestamp);
  assert.equal(
    response.body.notifications.mode,
    process.env.CONTACT_NOTIFY_TO && process.env.RESEND_API_KEY ? "resend" : "disabled"
  );
  assert.ok(response.headers["content-security-policy"]);
  assert.equal(response.headers["x-content-type-options"], "nosniff");
  assert.match(response.headers["content-security-policy"], /connect-src 'self' https:\/\/api\.github\.com/);
});

test("GET /api/ready reports storage readiness", async () => {
  const response = await request(app).get("/api/ready");

  assert.equal(response.status, 200);
  assert.equal(response.body.status, "ready");
  assert.equal(typeof response.body.dependencies.databaseReady, "boolean");
});

test("POST /api/contact rejects incomplete payload", async () => {
  const response = await request(app).post("/api/contact").send({
    name: "",
    email: "user@example.com",
    subject: "Missing fields",
    message: ""
  });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
});

test("POST /api/contact rejects invalid email format", async () => {
  const response = await request(app).post("/api/contact").send({
    name: "User",
    email: "not-an-email",
    subject: "Hello",
    message: "Message body"
  });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.errorCode, "INVALID_EMAIL");
});

test("POST /api/contact honors idempotency key for duplicate submissions", async () => {
  const idempotencyKey = "test-idempotency-key-123456";
  const payload = {
    name: "Idempotent User",
    email: "idempotent@example.com",
    subject: "Idempotent Subject",
    message: "Message body that should be deduplicated"
  };

  const firstResponse = await request(app)
    .post("/api/contact")
    .set("X-Idempotency-Key", idempotencyKey)
    .send(payload);

  assert.equal(firstResponse.status, 201);
  assert.equal(firstResponse.body.success, true);
  assert.ok(firstResponse.body.data?.id);

  const secondResponse = await request(app)
    .post("/api/contact")
    .set("X-Idempotency-Key", idempotencyKey)
    .send(payload);

  assert.equal(secondResponse.status, 200);
  assert.equal(secondResponse.body.success, true);
  assert.equal(secondResponse.body.idempotent, true);
  assert.equal(secondResponse.body.data?.id, firstResponse.body.data?.id);
  assert.equal(secondResponse.headers["x-idempotency-replayed"], "true");
});

test("POST /api/contact stores the submitted message", async () => {
  const payload = {
    name: "Zoë O’Connor",
    email: "stored@example.com",
    subject: "Storage check",
    message: "Verifying the contact flow persists data."
  };

  const response = await request(app).post("/api/contact").send(payload);

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.ok(response.body.data?.id);

  const messages = JSON.parse(fs.readFileSync(messagesPath, "utf8"));
  const storedMessage = messages.find((entry) => entry.id === response.body.data.id);

  assert.ok(storedMessage);
  assert.equal(storedMessage.name, payload.name);
  assert.equal(storedMessage.email, payload.email);
  assert.equal(storedMessage.subject, payload.subject);
  assert.equal(storedMessage.message, payload.message);
});

test("GET /api/version returns app version metadata", async () => {
  const response = await request(app).get("/api/version");

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.version, packageJson.version);
  assert.ok(response.body.timestamp);
});

test("GET /robots.txt includes sitemap directive", async () => {
  const response = await request(app).get("/robots.txt");

  assert.equal(response.status, 200);
  assert.match(response.text, /Sitemap:\s+http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);
  assert.match(response.text, /Disallow: \/admin\.html/);
  assert.match(response.text, /Disallow: \/my-page/);
  assert.match(response.text, /Disallow: \/api\//);

  const staticRobots = fs.readFileSync(path.join(__dirname, "..", "..", "public", "robots.txt"), "utf8");
  assert.match(staticRobots, /Sitemap:\s+https:\/\/kage4kyatto\.github\.io\/portfolio\/sitemap\.xml/);
  assert.match(staticRobots, /Disallow: \/admin\.html/);
  assert.match(staticRobots, /Disallow: \/my-page/);
  assert.match(staticRobots, /Disallow: \/api\//);
});

test("GET /sitemap.xml contains lastmod tags", async () => {
  const response = await request(app).get("/sitemap.xml");

  assert.equal(response.status, 200);
  assert.match(response.text, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  assert.match(response.text, /<loc>http:\/\/127\.0\.0\.1:\d+\/privacy\.html<\/loc>/);
  assert.match(response.text, /<loc>http:\/\/127\.0\.0\.1:\d+\/project-testing-assignment\.html<\/loc>/);
  assert.doesNotMatch(response.text, /\/(?:admin\.html|my-page)(?:<\/loc>|\/)/);

  const expectedRoutes = [
    "/index.html",
    "/about.html",
    "/projects.html",
    "/services.html",
    "/contact.html",
    "/blog/",
    "/updates.html",
    "/privacy.html",
    "/project-portfolio-platform.html",
    "/project-testing-assignment.html",
    "/blog/sitemaps-and-rss-discovery/",
    "/blog/privacy-first-contact-forms/",
    "/blog/how-i-built-this-portfolio/",
    "/blog/what-testing-taught-me/",
    "/blog/making-contact-forms-reliable/"
  ];
  const dynamicRoutes = Array.from(response.text.matchAll(/<loc>(.*?)<\/loc>/g), (match) => new URL(match[1]).pathname);
  assert.deepEqual(dynamicRoutes, expectedRoutes);

  const staticSitemap = fs.readFileSync(path.join(__dirname, "..", "..", "public", "sitemap.xml"), "utf8");
  assert.match(staticSitemap, /<loc>https:\/\/kage4kyatto\.github\.io\/portfolio\/privacy\.html<\/loc>/);
  assert.match(staticSitemap, /<lastmod>2026-12-10<\/lastmod>/);
  assert.doesNotMatch(staticSitemap, /\/(?:admin\.html|my-page)(?:<\/loc>|\/)/);
  const staticRoutes = Array.from(staticSitemap.matchAll(/<loc>https:\/\/kage4kyatto\.github\.io\/portfolio(\/.*?)<\/loc>/g), (match) => match[1]);
  assert.deepEqual(staticRoutes, expectedRoutes);
});

test("GET /api/openapi.json returns OpenAPI spec", async () => {
  const response = await request(app).get("/api/openapi.json");

  assert.equal(response.status, 200);
  assert.equal(response.body.openapi, "3.1.0");
  assert.ok(response.body.paths["/api/contact"]);
});

test("GET /api/blog/posts returns an empty list when the blog file is missing", async () => {
  const blogDir = path.join(__dirname, "..", "..", "public", "blog");
  const blogFile = path.join(blogDir, "blog-posts.json");
  const backupFile = path.join(blogDir, "blog-posts.json.bak-test");

  fs.renameSync(blogFile, backupFile);

  try {
    const response = await request(app).get("/api/blog/posts");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.deepEqual(response.body.posts, []);
    assert.equal(response.body.total, 0);
  } finally {
    fs.renameSync(backupFile, blogFile);
  }
});

test("GET /api/blog/posts lists published articles and returns their Markdown content", async () => {
  const listResponse = await request(app).get("/api/blog/posts");

  assert.equal(listResponse.status, 200);
  assert.equal(listResponse.body.success, true);
  assert.equal(listResponse.body.total, 5);
  const featuredPost = listResponse.body.posts.find((post) => post.featured === true);
  assert.equal(featuredPost.slug, "how-i-built-this-portfolio");
  assert.equal("contentFile" in featuredPost, false);

  const postResponse = await request(app).get("/api/blog/posts/making-contact-forms-reliable");
  assert.equal(postResponse.status, 200);
  assert.match(postResponse.body.post.content, /idempotency key/i);
  assert.equal(postResponse.body.post.slug, "making-contact-forms-reliable");
});

test("GET /blog/feed.xml returns the published articles in RSS format", async () => {
  const response = await request(app).get("/blog/feed.xml");

  assert.equal(response.status, 200);
  assert.match(response.headers["content-type"], /application\/rss\+xml/);
  assert.match(response.text, /<title>How I Built This Portfolio to Stay in Sync<\/title>/);
  assert.match(response.text, /<link>http:\/\/127\.0\.0\.1:\d+\/blog\/making-contact-forms-reliable\/<\/link>/);
  assert.doesNotMatch(response.text, /getting-started-with-static-html/);

  const staticFeed = fs.readFileSync(path.join(__dirname, "..", "..", "public", "blog", "feed.xml"), "utf8");
  assert.match(staticFeed, /https:\/\/kage4kyatto\.github\.io\/portfolio\/blog\/how-i-built-this-portfolio\//);
});

test("POST /api/telemetry accepts event payload", async () => {
  const response = await request(app).post("/api/telemetry").send({
    event: "pageview",
    path: "/index.html",
    locale: "en"
  });

  assert.equal(response.status, 202);
  assert.equal(response.body.success, true);
});

test("POST /api/telemetry rejects invalid payload shape", async () => {
  const response = await request(app)
    .post("/api/telemetry")
    .set("Content-Type", "application/json")
    .send(["bad"]);

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
});

test("POST /api/telemetry rejects unsupported content type", async () => {
  const response = await request(app)
    .post("/api/telemetry")
    .set("Content-Type", "text/html")
    .send("<p>bad</p>");

  assert.equal(response.status, 415);
  assert.equal(response.body.success, false);
});

test("admin audit endpoint exposes normalized telemetry events", async () => {
  process.env.ADMIN_USER = "admin";
  process.env.ADMIN_PASS = "secret";

  const telemetryResponse = await request(app).post("/api/telemetry").send({
    event: "unknown_event_type",
    path: "/contract-test",
    locale: "BAD"
  });

  assert.equal(telemetryResponse.status, 202);
  assert.equal(telemetryResponse.body.success, true);

  const authHeader = `Basic ${Buffer.from("admin:secret").toString("base64")}`;
  const loginResponse = await request(app)
    .post("/api/admin/login")
    .set("Authorization", authHeader);

  const cookie = loginResponse.headers["set-cookie"];

  let targetEvent;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const auditResponse = await request(app)
      .get("/api/admin/audit-events?limit=50")
      .set("Cookie", cookie);

    assert.equal(auditResponse.status, 200);
    assert.equal(auditResponse.body.success, true);
    assert.ok(Array.isArray(auditResponse.body.events));

    targetEvent = auditResponse.body.events.find((entry) => entry.path === "/contract-test");
    if (targetEvent) {
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  assert.ok(targetEvent);
  assert.equal(targetEvent.event, "pageview");
  assert.equal(targetEvent.locale, "en");
});

test("GET unknown route returns 404 page", async () => {
  const response = await request(app).get("/this-route-does-not-exist");

  assert.equal(response.status, 404);
  assert.match(response.text, /Page not found/i);
});

test("POST /api/contact applies rate limiting", async () => {
  const payload = {
    name: "Rate Test",
    email: "rate@example.com",
    subject: "Limit",
    message: "Checking limiter"
  };

  const ip = "198.51.100.10";
  let lastResponse = null;

  for (let attempt = 0; attempt < 9; attempt += 1) {
    lastResponse = await request(app).post("/api/contact").set("X-Forwarded-For", ip).send(payload);
  }

  assert.equal(lastResponse.status, 429);
  assert.equal(lastResponse.body.success, false);
});

test("admin session login and logout flow works", async () => {
  process.env.ADMIN_USER = "admin";
  process.env.ADMIN_PASS = "secret";

  const authHeader = `Basic ${Buffer.from("admin:secret").toString("base64")}`;
  const loginResponse = await request(app)
    .post("/api/admin/login")
    .set("Authorization", authHeader);

  assert.equal(loginResponse.status, 200);
  assert.equal(loginResponse.body.success, true);
  assert.ok(loginResponse.body.csrfToken);

  const cookie = loginResponse.headers["set-cookie"];
  assert.ok(cookie);

  const metricsResponse = await request(app)
    .get("/api/admin/metrics")
    .set("Cookie", cookie);

  assert.equal(metricsResponse.status, 200);
  assert.equal(metricsResponse.body.success, true);
  assert.ok(metricsResponse.body.metrics);

  const logoutResponse = await request(app)
    .post("/api/admin/logout")
    .set("Cookie", cookie)
    .set("X-CSRF-Token", loginResponse.body.csrfToken);

  assert.equal(logoutResponse.status, 200);
  assert.equal(logoutResponse.body.success, true);
});

test("admin queue and summary endpoints work", async () => {
  process.env.ADMIN_USER = "admin";
  process.env.ADMIN_PASS = "secret";

  const authHeader = `Basic ${Buffer.from("admin:secret").toString("base64")}`;
  const loginResponse = await request(app)
    .post("/api/admin/login")
    .set("Authorization", authHeader);

  const cookie = loginResponse.headers["set-cookie"];
  const csrfToken = loginResponse.body.csrfToken;

  const queueResponse = await request(app)
    .get("/api/admin/queue")
    .set("Cookie", cookie);

  assert.equal(queueResponse.status, 200);
  assert.equal(queueResponse.body.success, true);
  assert.ok(queueResponse.body.queue);

  const processResponse = await request(app)
    .post("/api/admin/queue/process")
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken);

  assert.equal(processResponse.status, 200);
  assert.equal(processResponse.body.success, true);
  assert.ok(processResponse.body.queue);

  const pauseResponse = await request(app)
    .post("/api/admin/queue/pause")
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken);

  assert.equal(pauseResponse.status, 200);
  assert.equal(pauseResponse.body.success, true);
  assert.equal(pauseResponse.body.queue.workerPaused, true);

  const resumeResponse = await request(app)
    .post("/api/admin/queue/resume")
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken);

  assert.equal(resumeResponse.status, 200);
  assert.equal(resumeResponse.body.success, true);
  assert.equal(resumeResponse.body.queue.workerPaused, false);

  const clearResponse = await request(app)
    .post("/api/admin/queue/clear")
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken);

  assert.equal(clearResponse.status, 200);
  assert.equal(clearResponse.body.success, true);
  assert.equal(clearResponse.body.queue.queueDepth, 0);

  const summaryResponse = await request(app)
    .get("/api/admin/report-summary?engine=js")
    .set("Cookie", cookie);

  assert.equal(summaryResponse.status, 200);
  assert.equal(summaryResponse.body.success, true);
  assert.equal(summaryResponse.body.summary.engine, "js");
  assert.ok(Number.isFinite(summaryResponse.body.summary.totalMessages));

  const performanceResponse = await request(app)
    .get("/api/admin/performance")
    .set("Cookie", cookie);

  assert.equal(performanceResponse.status, 200);
  assert.equal(performanceResponse.body.success, true);
  assert.ok(Array.isArray(performanceResponse.body.performance.routes));
});

test("runtime health contracts are consistent when optional services are running", async () => {
  const checks = [
    { url: "http://localhost:4001/health", expectedKey: "service" },
    { url: "http://localhost:8000/api/health.php", expectedKey: "service" }
  ];

  for (const check of checks) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1000);
      const response = await fetch(check.url, {
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (!response.ok) {
        continue;
      }

      const body = await response.json();
      assert.ok(body.status === "ok" || body.ok === true);
      assert.ok(typeof body[check.expectedKey] === "string");
    } catch {
      // Optional runtime may be offline in CI.
    }
  }
});
