import test from "node:test";
import assert from "node:assert/strict";
import { createLocalSession } from "../src/localAuth.ts";

const member = { id: "personal-account", role: "traveler", display_name: "Traveler" };

test("registration sends credentials to the local API and verifies the resulting cookie session", async () => {
  const calls = [];
  const client = createLocalSession(async (path, init) => {
    calls.push({ path, init });
    return Response.json(path === "/api/auth" ? member : { user: member });
  });
  await client.register(" traveler@example.test ", "a-long-password", " Traveler ");
  assert.equal(calls[0].path, "/api/auth/register");
  assert.deepEqual(JSON.parse(calls[0].init.body), { email: "traveler@example.test", password: "a-long-password", display_name: "Traveler" });
  assert.equal(calls[0].init.credentials, "same-origin");
  assert.equal(calls[1].path, "/api/auth");
  assert.equal(client.getMember().id, member.id);
  assert.equal(await client.getAccessToken(), "");
});

test("restore uses an existing cookie and never selects a demonstration identity", async () => {
  const calls = [];
  const client = createLocalSession(async (path, init) => {
    calls.push(path); assert.equal(init.credentials, "same-origin");
    return Response.json(member);
  });
  await Promise.all([client.restore(), client.restore()]);
  assert.deepEqual(calls, ["/api/auth"]);
  assert.equal(client.getMember().id, member.id);
});

test("invalid credentials and unauthorized memberships never open the app", async () => {
  const rejected = createLocalSession(async () => Response.json({ detail: "Email or password is incorrect" }, { status: 401 }));
  await assert.rejects(rejected.signIn("wrong@example.test", "incorrect"), /Email or password/);
  assert.equal(rejected.getMember(), null);
  const invalid = createLocalSession(async path => Response.json(path === "/api/auth" ? { id: "unknown", role: "invented" } : {}));
  await assert.rejects(invalid.signIn("wrong@example.test", "incorrect"), /authorized access/);
  assert.equal(invalid.getMember(), null);
});

test("sign-out revokes the cookie before the UI reports a completed sign-out", async () => {
  const calls = [];
  const client = createLocalSession(async path => { calls.push(path); return Response.json(path === "/api/auth" ? member : {}); });
  await client.restore(); await client.signOut();
  assert.deepEqual(calls, ["/api/auth", "/api/auth/logout"]);
  assert.equal(client.getMember(), null);
  await assert.rejects(client.getAccessToken(), /Sign in/);
});

test("a failed logout keeps the session visible so a cookie is not falsely reported as revoked", async () => {
  const client = createLocalSession(async path => path === "/api/auth" ? Response.json(member) : new Response("", { status: 503 }));
  await client.restore(); await assert.rejects(client.signOut(), /Sign-out could not/);
  assert.equal(client.getMember().id, member.id);
});

test("an invalidated session rejects an in-flight restore instead of restoring a signed-out user", async () => {
  let finish;
  const client = createLocalSession(async () => new Promise(resolve => { finish = resolve; }));
  const restoring = client.restore();
  client.invalidate();
  finish(Response.json(member));
  assert.equal(await restoring, null);
  assert.equal(client.getMember(), null);
});
