const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("blog requests use fresh network data while static data remains available offline", async () => {
  const handlers = {};
  const requests = [];
  let offline = false;
  let cached;
  const source = fs.readFileSync(path.join(__dirname, "../../public/service-worker.js"), "utf8");
  vm.runInNewContext(source, {
    URL,
    self: {
      location: { origin: "https://example.com" },
      addEventListener: (name, handler) => { handlers[name] = handler; }
    },
    fetch: async (request, options) => {
      requests.push({ url: request.url, cache: options.cache });
      if (offline) {
        throw new Error("Offline");
      }
      return { status: 200, ok: true, clone() { return this; } };
    },
    caches: {
      open: async () => ({ put: async (_request, response) => { cached = response; } }),
      match: async () => cached
    }
  });

  for (const pathname of ["/api/blog/posts?limit=50&offset=0", "/blog/blog-posts.json"]) {
    let response;
    handlers.fetch({
      request: { method: "GET", url: `https://example.com${pathname}` },
      respondWith: (promise) => { response = promise; }
    });
    assert.equal((await response).status, 200);
  }
  assert.deepEqual(requests.map((request) => request.cache), ["no-store", "no-store"]);

  offline = true;
  let response;
  handlers.fetch({
    request: { method: "GET", url: "https://example.com/blog/blog-posts.json" },
    respondWith: (promise) => { response = promise; }
  });
  assert.equal((await response).status, 200);
});

test("GitHub commit feed reports network failure instead of returning cached commits", async () => {
  const handlers = {};
  const cachedResponse = { status: 200 };
  let offline = false;
  let cacheReads = 0;
  const source = fs.readFileSync(path.join(__dirname, "../../public/service-worker.js"), "utf8");
  vm.runInNewContext(source, {
    URL,
    self: {
      location: { origin: "https://example.com" },
      addEventListener: (name, handler) => { handlers[name] = handler; }
    },
    fetch: async () => {
      if (offline) {
        throw new Error("Offline");
      }
      return cachedResponse;
    },
    caches: {
      match: async () => { cacheReads += 1; return cachedResponse; },
      open: async () => ({ put: async () => {} })
    }
  });

  const request = {
    method: "GET",
    url: "https://api.github.com/repos/Kage4Kyatto/portfolio/commits?per_page=5"
  };
  const getResponse = () => {
    let response;
    handlers.fetch({ request, respondWith: (promise) => { response = promise; } });
    return response;
  };

  assert.equal(await getResponse(), cachedResponse);
  offline = true;
  await assert.rejects(getResponse(), /Offline/);
  assert.equal(cacheReads, 0);
});
