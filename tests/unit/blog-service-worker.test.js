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
