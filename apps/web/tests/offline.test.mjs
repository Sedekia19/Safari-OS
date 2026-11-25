import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const source = readFileSync(
  new URL("../public/sw.js", import.meta.url),
  "utf8",
);
function worker() {
  const listeners = {},
    removed = [],
    saved = [],
    entries = new Map();
  let installed = false,
    claimed = false;
  const ctx = {
    URL,
    Response,
    fetch: async () =>
      new Response(
        JSON.stringify({
          files: ["/", "/assets/app-hash.js", "/assets/app-hash.css"],
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    self: {
      location: { origin: "https://safari.test" },
      addEventListener: (name, fn) => {
        listeners[name] = fn;
      },
      skipWaiting: async () => {
        installed = true;
      },
      clients: {
        claim: async () => {
          claimed = true;
        },
      },
    },
    caches: {
      open: async () => ({
        addAll: async (files) => saved.push(...files),
        put: async (key, val) =>
          entries.set(typeof key === "string" ? key : key.url, val),
      }),
      keys: async () => [
        "safari-shell-old",
        "safari-shell-__BUILD_VERSION__",
        "another-app-cache",
      ],
      delete: async (key) => removed.push(key),
      match: async (key) =>
        entries.get(typeof key === "string" ? key : key.url),
    },
  };
  vm.runInNewContext(source, ctx);
  return {
    listeners,
    ctx,
    removed,
    saved,
    entries,
    get installed() {
      return installed;
    },
    get claimed() {
      return claimed;
    },
  };
}
test("offline installation precaches every generated shell asset before activating", async () => {
  const w = worker();
  let pending;
  w.listeners.install({ waitUntil: (p) => (pending = p) });
  await pending;
  assert.deepEqual(w.saved, [
    "/",
    "/assets/app-hash.js",
    "/assets/app-hash.css",
  ]);
  assert.equal(w.installed, true);
});
test("activation only removes previous SAFARI caches", async () => {
  const w = worker();
  let pending;
  w.listeners.activate({ waitUntil: (p) => (pending = p) });
  await pending;
  assert.deepEqual(w.removed, ["safari-shell-old"]);
  assert.equal(w.claimed, true);
});
test("API responses, mutations, and third-party tiles never enter the shell cache", () => {
  const w = worker();
  for (const [url, method] of [
    ["https://safari.test/api/state", "GET"],
    ["https://safari.test/api/journeys", "POST"],
    ["https://tile.openstreetmap.org/1/0/1.png", "GET"],
  ]) {
    let called = false;
    w.listeners.fetch({
      request: { url, method },
      respondWith: () => (called = true),
    });
    assert.equal(called, false);
  }
});
test("offline navigation falls back to the shell while hashed assets use their own cache entry", async () => {
  const w = worker();
  w.ctx.fetch = async () => {
    throw new Error("Offline");
  };
  w.entries.set("/", new Response("cached shell"));
  w.entries.set(
    "https://safari.test/assets/app-hash.js",
    new Response("cached script"),
  );
  let result;
  w.listeners.fetch({
    request: {
      url: "https://safari.test/journey",
      method: "GET",
      mode: "navigate",
    },
    respondWith: (p) => (result = p),
  });
  assert.equal(await (await result).text(), "cached shell");
  w.listeners.fetch({
    request: {
      url: "https://safari.test/assets/app-hash.js",
      method: "GET",
      mode: "cors",
    },
    respondWith: (p) => (result = p),
  });
  assert.equal(await (await result).text(), "cached script");
});


test('same-origin cached shell assets remain available when preview responses vary by Origin',async()=>{
  const w=worker();w.ctx.fetch=async()=>{throw new Error('Offline')};
  let options;
  w.ctx.caches.match=async(request,lookup)=>{options=lookup;return lookup?.ignoreVary?new Response('origin-independent public script'):undefined;};
  let result;w.listeners.fetch({request:{url:'https://safari.test/assets/app.js',method:'GET',mode:'cors'},respondWith:p=>result=p});
  assert.equal(await(await result).text(),'origin-independent public script');
  assert.equal(options.ignoreVary,true);
});
