// Updated 2026-07-07
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");

const projectRoot = path.join(__dirname, "..", "..");

const getAvailablePort = async () => {
  return new Promise((resolve, reject) => {
    const server = net.createServer();

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = Number(address && address.port);
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(port);
      });
    });
  });
};

const startServer = async (env) => {
  const child = spawn("node", ["server.js"], {
    cwd: projectRoot,
    env,
    stdio: ["ignore", "pipe", "pipe"]
  });

  let startupOutput = "";

  const ready = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Server did not start in time. Output: ${startupOutput}`));
    }, 10000);

    const onData = (chunk) => {
      const text = String(chunk || "");
      startupOutput += text;
      if (text.includes("Portfolio server running on")) {
        clearTimeout(timeout);
        resolve();
      }
    };

    const onExit = (code) => {
      clearTimeout(timeout);
      reject(new Error(`Server exited before startup with code ${code}. Output: ${startupOutput}`));
    };

    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("exit", onExit);
  });

  await ready;

  const stop = async () => {
    if (child.killed) {
      return;
    }

    await new Promise((resolve) => {
      const onExit = () => resolve();
      child.once("exit", onExit);
      child.kill("SIGTERM");
      setTimeout(() => {
        if (!child.killed) {
          child.kill("SIGKILL");
        }
      }, 2000);
    });
  };

  return { child, stop };
};

test("production robots and sitemap use configured SITE_BASE_URL", async () => {
  const port = await getAvailablePort();
  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
    SITE_BASE_URL: "https://kage4kyatto.github.io",
    DATABASE_URL: "postgresql://portfolio:portfolio@127.0.0.1:5432/portfolio",
    ADMIN_USER: "admin",
    ADMIN_PASS: "secret",
    ADMIN_SESSION_SECRET: "test-production-session-secret"
  };

  const { stop } = await startServer(env);

  try {
    const robotsResponse = await fetch(`http://127.0.0.1:${port}/robots.txt`, {
      headers: {
        Host: "attacker.invalid"
      }
    });
    const robotsText = await robotsResponse.text();

    assert.equal(robotsResponse.status, 200);
    assert.match(robotsText, /Sitemap:\s+https:\/\/kage4kyatto\.github\.io\/sitemap\.xml/);
    assert.doesNotMatch(robotsText, /attacker\.invalid/);

    const sitemapResponse = await fetch(`http://127.0.0.1:${port}/sitemap.xml`, {
      headers: {
        Host: "evil.invalid"
      }
    });
    const sitemapText = await sitemapResponse.text();

    assert.equal(sitemapResponse.status, 200);
    assert.match(sitemapText, /<loc>https:\/\/kage4kyatto\.github\.io\/index\.html<\/loc>/);
    assert.doesNotMatch(sitemapText, /evil\.invalid/);

    const homeResponse = await fetch(`http://127.0.0.1:${port}/`, {
      headers: {
        Host: "malicious.invalid"
      }
    });
    const homeHtml = await homeResponse.text();

    assert.equal(homeResponse.status, 200);
    assert.match(homeHtml, /<link rel="canonical" href="https:\/\/kage4kyatto\.github\.io\/index\.html"/);
    assert.match(homeHtml, /<meta property="og:image" content="https:\/\/kage4kyatto\.github\.io\/assets\/img\/og-image\.png"/);
    assert.match(homeHtml, /<meta name="twitter:image" content="https:\/\/kage4kyatto\.github\.io\/assets\/img\/og-image\.png"/);
    const imageResponse = await fetch(`http://127.0.0.1:${port}/assets/img/og-image.png`);
    assert.equal(imageResponse.status, 200);
    assert.match(imageResponse.headers.get("content-type"), /^image\/png/);

    const pageResponse = await fetch(`http://127.0.0.1:${port}/project-portfolio-platform.html`, {
      headers: {
        Host: "malicious.invalid"
      }
    });
    const pageHtml = await pageResponse.text();

    assert.equal(pageResponse.status, 200);
    assert.match(pageHtml, /<link rel="canonical" href="https:\/\/kage4kyatto\.github\.io\/project-portfolio-platform\.html"/);
    assert.match(pageHtml, /<meta property="og:url" content="https:\/\/kage4kyatto\.github\.io\/project-portfolio-platform\.html"/);
    assert.match(pageHtml, /<meta property="og:image" content="https:\/\/kage4kyatto\.github\.io\/assets\/img\/og-image\.png"/);
    assert.match(pageHtml, /<meta name="twitter:card" content="summary_large_image"/);
    assert.match(pageHtml, /<meta name="twitter:title" content="Portfolio Website Platform \| Project"/);
    assert.match(pageHtml, /<meta name="twitter:description" content="Technical breakdown of the portfolio platform/);
    assert.match(pageHtml, /<meta name="twitter:image" content="https:\/\/kage4kyatto\.github\.io\/assets\/img\/og-image\.png"/);
    assert.match(pageHtml, /"url": "https:\/\/kage4kyatto\.github\.io\/project-portfolio-platform\.html"/);
    assert.doesNotMatch(pageHtml, /malicious\.invalid/);

    const blogResponse = await fetch(`http://127.0.0.1:${port}/blog/how-i-built-this-portfolio/`, {
      headers: { Host: "malicious.invalid" }
    });
    const blogHtml = await blogResponse.text();
    assert.equal(blogResponse.status, 200);
    assert.match(blogHtml, /<meta name="twitter:card" content="summary_large_image"/);
    assert.match(blogHtml, /<meta name="twitter:title" content="How I Built This Portfolio to Stay in Sync \| Soeraj Balak"/);
    assert.match(blogHtml, /<meta name="twitter:description" content="How this portfolio uses reusable HTML templates/);
    assert.match(blogHtml, /<meta name="twitter:image" content="https:\/\/kage4kyatto\.github\.io\/assets\/img\/og-image\.png"/);
    assert.doesNotMatch(blogHtml, /malicious\.invalid/);

    for (const route of ["/my-page", "/my-page.html"]) {
      const myPageResponse = await fetch(`http://127.0.0.1:${port}${route}`);
      const myPageHtml = await myPageResponse.text();

      assert.equal(myPageResponse.status, 200);
      assert.match(myPageHtml, /<link rel="canonical" href="https:\/\/kage4kyatto\.github\.io\/my-page"/);
      assert.match(myPageHtml, /<meta name="robots" content="noindex,nofollow"/);
    }
  } finally {
    await stop();
  }
});

test("production readiness returns 503 when PostgreSQL is unreachable", async () => {
  const port = await getAvailablePort();
  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
    SITE_BASE_URL: "https://portfolio.example.net",
    PORTFOLIO_DATABASE_URL: "postgresql://portfolio:portfolio@127.0.0.1:1/portfolio",
    ADMIN_USER: "admin",
    ADMIN_PASS: "secret",
    ADMIN_SESSION_SECRET: "test-production-session-secret"
  };

  const { stop } = await startServer(env);

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/ready`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.status, "not_ready");
    assert.equal(body.dependencies.databaseReady, false);
  } finally {
    await stop();
  }
});

test("production uses Render's assigned URL when SITE_BASE_URL is unset", async () => {
  const port = await getAvailablePort();
  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
    SITE_BASE_URL: "",
    RENDER_EXTERNAL_URL: "https://portfolio-fullstack-site.onrender.com",
    DATABASE_URL: "postgresql://portfolio:portfolio@127.0.0.1:5432/portfolio",
    ADMIN_USER: "admin",
    ADMIN_PASS: "secret",
    ADMIN_SESSION_SECRET: "test-production-session-secret"
  };

  const { stop } = await startServer(env);

  try {
    const response = await fetch(`http://127.0.0.1:${port}/robots.txt`, {
      headers: { Host: "attacker.invalid" }
    });
    const robotsText = await response.text();

    assert.equal(response.status, 200);
    assert.match(robotsText, /Sitemap:\s+https:\/\/portfolio-fullstack-site\.onrender\.com\/sitemap\.xml/);
    assert.doesNotMatch(robotsText, /attacker\.invalid/);
  } finally {
    await stop();
  }
});
