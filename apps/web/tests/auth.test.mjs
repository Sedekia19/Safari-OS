import test from "node:test";
import assert from "node:assert/strict";
import { readAuthConfig, createAuthSession } from "../src/authSession.ts";
const config = {
  url: "https://safari-test.supabase.co",
  publicKey: "sb_publishable_test",
};
const member = {
  id: "enrolled-user",
  role: "traveler",
  display_name: "Test traveler",
};
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const session = (
  token = "access-first",
  refresh = "refresh-first",
  expires = 1000,
) => ({ access_token: token, refresh_token: refresh, expires_at: expires });

test("absent Supabase configuration leaves local password authentication selected", () => {
  assert.deepEqual(readAuthConfig({}), {
    enabled: false,
    config: null,
    error: "",
  });
});

test("partial, insecure, or secret Supabase configuration cannot fall back to demo sign-in", () => {
  for (const env of [
    { VITE_SUPABASE_URL: config.url },
    { VITE_SUPABASE_ANON_KEY: config.publicKey },
    {
      VITE_SUPABASE_URL: "http://example.com",
      VITE_SUPABASE_ANON_KEY: config.publicKey,
    },
    {
      VITE_SUPABASE_URL: config.url,
      VITE_SUPABASE_ANON_KEY: "sb_secret_private",
    },
  ]) {
    const result = readAuthConfig(env);
    assert.equal(result.enabled, true);
    assert.equal(result.config, null);
    assert.ok(result.error);
  }
  const service = "x." + btoa(JSON.stringify({ role: "service_role" })) + ".x";
  assert.equal(
    readAuthConfig({
      VITE_SUPABASE_URL: config.url,
      VITE_SUPABASE_ANON_KEY: service,
    }).config,
    null,
  );
});

test("password sign-in verifies backend membership before exposing a token or identity", async () => {
  const calls = [];
  let client;
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (url === "/api/auth") {
      assert.equal(client.getMember(), null);
      assert.equal(options.headers.Authorization, "Bearer access-first");
      return json(member);
    }
    return json(session());
  };
  client = createAuthSession(config, fetcher, () => 0);
  assert.equal(
    await client.signIn(" test@example.com ", "test-only-password"),
    "access-first",
  );
  assert.equal(calls[0].url, config.url + "/auth/v1/token?grant_type=password");
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    email: "test@example.com",
    password: "test-only-password",
  });
  assert.equal(calls[0].options.headers.apikey, config.publicKey);
  assert.deepEqual(client.getMember(), member);
  assert.equal(await client.getAccessToken(), "access-first");
});

test("a valid Supabase token without SAFARI OS membership never opens an app session", async () => {
  const client = createAuthSession(
    config,
    async (url) =>
      url === "/api/auth"
        ? json({ detail: "not enrolled" }, 403)
        : json(session()),
    () => 0,
  );
  await assert.rejects(
    client.signIn("unknown@example.com", "test-only"),
    /not enrolled/,
  );
  assert.equal(client.getMember(), null);
  await assert.rejects(client.getAccessToken(), /Sign in/);
});

test("unknown server roles and expired token responses fail closed", async () => {
  const unknown = createAuthSession(
    config,
    async (url) =>
      url === "/api/auth"
        ? json({ ...member, role: "invented-admin" })
        : json(session()),
    () => 0,
  );
  await assert.rejects(
    unknown.signIn("test@example.com", "test-only"),
    /no authorized/,
  );
  const expired = createAuthSession(
    config,
    async () => json(session("old", "old-refresh", -1)),
    () => 0,
  );
  await assert.rejects(
    expired.signIn("test@example.com", "test-only"),
    /invalid or expired/,
  );
});

test("concurrent requests share one refresh and reverify the rotated token", async () => {
  let now = 0,
    refreshes = 0,
    verified = 0;
  const fetcher = async (url, options) => {
    if (url === "/api/auth") {
      verified++;
      return json(member);
    }
    if (url.includes("grant_type=refresh_token")) {
      refreshes++;
      assert.deepEqual(JSON.parse(options.body), {
        refresh_token: "refresh-first",
      });
      return json(session("access-rotated", "refresh-rotated", 2000));
    }
    return json(session());
  };
  const client = createAuthSession(config, fetcher, () => now);
  await client.signIn("test@example.com", "test-only");
  now = 950000;
  const tokens = await Promise.all([
    client.getAccessToken(),
    client.getAccessToken(),
    client.getAccessToken(),
  ]);
  assert.deepEqual(tokens, [
    "access-rotated",
    "access-rotated",
    "access-rotated",
  ]);
  assert.equal(refreshes, 1);
  assert.equal(verified, 2);
});

test("refresh failure clears the identity and notifies the gate instead of using an expired token", async () => {
  let now = 0,
    changes = 0;
  const fetcher = async (url) =>
    url === "/api/auth"
      ? json(member)
      : url.includes("refresh_token")
        ? json({ error: "expired" }, 400)
        : json(session());
  const client = createAuthSession(config, fetcher, () => now);
  const unsubscribe = client.subscribe(() => changes++);
  await client.signIn("test@example.com", "test-only");
  now = 950000;
  await assert.rejects(client.getAccessToken(), /session expired/);
  assert.equal(client.getMember(), null);
  assert.ok(changes >= 3);
  unsubscribe();
});

test("sign-out clears browser identity even when the remote revocation channel is unavailable", async () => {
  const client = createAuthSession(
    config,
    async (url) => {
      if (url.includes("/logout")) throw new Error("offline");
      return url === "/api/auth" ? json(member) : json(session());
    },
    () => 0,
  );
  await client.signIn("test@example.com", "test-only");
  await client.signOut();
  assert.equal(client.getMember(), null);
  await assert.rejects(client.getAccessToken(), /Sign in/);
});

test("sign-out during an in-flight membership check prevents a late session from returning", async () => {
  let release, started;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const entered = new Promise((resolve) => {
    started = resolve;
  });
  const client = createAuthSession(
    config,
    async (url) => {
      if (url === "/api/auth") {
        started();
        await pending;
        return json(member);
      }
      return json(session());
    },
    () => 0,
  );
  const login = client.signIn("test@example.com", "test-only");
  await entered;
  await client.signOut();
  release();
  await assert.rejects(login, /session changed/);
  assert.equal(client.getMember(), null);
});

test("production presentation routes cannot select another role or open the demo simulator", async () => {
  const { authorizedPage } = await import("../src/authSession.ts");
  assert.equal(authorizedPage("provider", "explore"), "partner");
  assert.equal(authorizedPage("provider", "partner"), "partner");
  assert.equal(authorizedPage("provider", "settings"), "settings");
  assert.equal(authorizedPage("traveler", "command"), "explore");
  assert.equal(authorizedPage("traveler", "demo"), "explore");
  assert.equal(authorizedPage("ops", "journey"), "command");
  assert.equal(authorizedPage("ops", "recovery"), "recovery");
  assert.equal(authorizedPage("superadmin", "demo"), "command");
  assert.equal(authorizedPage(undefined, "demo"), "demo");
});
