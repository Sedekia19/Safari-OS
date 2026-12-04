import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Bundle the real TSX components, retaining the actual React, Motion and icon packages.
// The temporary module lives beside the tests so Node resolves those packages normally.
const directory = dirname(fileURLToPath(import.meta.url));
const temporary = await mkdtemp(join(directory, ".ssr-"));
const bundle = join(temporary, "components.mjs");
after(async () => {
  await unlink(bundle).catch(() => {});
  await rmdir(temporary);
});
const compiled = await build({
  entryPoints: [join(directory, "../src/components.tsx")],
  bundle: true,
  platform: "node",
  format: "esm",
  jsx: "automatic",
  write: false,
  external: [
    "react",
    "react/jsx-runtime",
    "react-dom",
    "react-dom/server",
    "framer-motion",
    "lucide-react",
  ],
});
await writeFile(bundle, compiled.outputFiles[0].text, "utf8");
const { RecoveryCard, Timeline, BudgetCard, RequestBox, EventFeed } =
  await import(pathToFileURL(bundle).href);
const render = (component, props) =>
  renderToStaticMarkup(createElement(component, props));

const journey = {
  id: "journey-demo",
  title: "A day in Zanzibar",
  destination: "Zanzibar",
  date: "2026-11-28",
  currency: "USD",
  budget_minor: 10000,
  status: "DISRUPTED",
  request: "Culture, food and sunset",
  budget: {
    estimated_minor: 7900,
    committed_minor: 5500,
    paid_minor: 1200,
    remaining_minor: 4500,
  },
  activities: [
    {
      id: "culture",
      provider_id: "guide",
      title: "Stone Town heritage walk",
      category: "culture",
      start_time: "2026-11-28T12:00:00+03:00",
      end_time: "2026-11-28T14:00:00+03:00",
      cost_minor: 3000,
      status: "CANCELED",
      lat: -6.162,
      lng: 39.19,
      dependencies: [],
      explanation: "Fictional demo guide",
    },
    {
      id: "food",
      provider_id: "restaurant",
      title: "Local seafood table",
      category: "food",
      start_time: "2026-11-28T14:15:00+03:00",
      end_time: "2026-11-28T15:15:00+03:00",
      cost_minor: 2000,
      status: "CONFIRMED",
      lat: -6.163,
      lng: 39.191,
      dependencies: ["culture"],
      explanation: "Fictional demo restaurant",
    },
    {
      id: "sunset",
      provider_id: "boat",
      title: "Sunset experience",
      category: "sunset",
      start_time: "2026-11-28T16:30:00+03:00",
      end_time: "2026-11-28T17:30:00+03:00",
      cost_minor: 2500,
      status: "CONFIRMED",
      lat: -6.164,
      lng: 39.192,
      dependencies: ["food"],
      explanation: "Fictional demo experience",
    },
  ],
};
const recovery = {
  id: "recovery-demo",
  journey_id: journey.id,
  activity_id: "culture",
  status: "AWAITING_TRAVELER_APPROVAL",
  reason: "Provider canceled the reservation",
  affected_activity_ids: ["food", "sunset"],
  options: [
    {
      provider_id: "replacement-guide",
      provider_name: "Replacement demo guide",
      cost_minor: 2800,
      start_time: "2026-11-28T12:00:00+03:00",
      end_time: "2026-11-28T13:30:00+03:00",
      savings_minor: 200,
      delay_minutes: 0,
      explanation:
        "Fits recorded availability, budget, and downstream dependencies.",
    },
  ],
};
const api = { busy: false, online: true, state: { user: { id: "traveler", role: "traveler" } }, action: async () => null };
const buttonTag = (html, testId) =>
  html.match(new RegExp(`<button\\b[^>]*data-testid="${testId}"[^>]*>`))?.[0];

test("pending replacement is explicitly awaiting provider, with no recovered headline or approval controls", () => {
  const html = render(RecoveryCard, {
    recovery: { ...recovery, status: "AWAITING_PROVIDER" },
    journey,
    api,
  });
  assert.match(html, /awaiting provider/);
  assert.match(html, /Waiting for the provider/);
  assert.doesNotMatch(html, /Your journey is back on track/);
  assert.equal(buttonTag(html, "approve-recovery"), undefined);
  assert.equal(buttonTag(html, "reject-recovery"), undefined);
});

test("only traveler-approval state offers enabled approve and reject controls", () => {
  const html = render(RecoveryCard, { recovery, journey, api });
  const approve = buttonTag(html, "approve-recovery");
  const reject = buttonTag(html, "reject-recovery");
  assert.ok(approve);
  assert.ok(reject);
  assert.doesNotMatch(approve, /disabled/);
  assert.doesNotMatch(html, /Your journey is back on track/);
  assert.match(html, /2 dependencies checked/);
});

test("operations users can inspect recovery without impersonating the traveler", () => {
  const html = render(RecoveryCard, { recovery, journey, api: { ...api, state: { user: { id: "operator", role: "ops" } } } });
  assert.equal(buttonTag(html, "approve-recovery"), undefined);
  assert.equal(buttonTag(html, "reject-recovery"), undefined);
  assert.match(html, /Replacement demo guide/);
});

test("offline or active mutation disables replacement approval", () => {
  for (const unavailable of [
    { ...api, online: false },
    { ...api, busy: true },
  ]) {
    const html = render(RecoveryCard, { recovery, journey, api: unavailable });
    assert.match(buttonTag(html, "approve-recovery"), /disabled/);
  }
});

test("only a recovered state receives the recovered headline and no new approval action", () => {
  const html = render(RecoveryCard, {
    recovery: { ...recovery, status: "RECOVERED" },
    journey,
    api,
  });
  assert.match(html, /Your journey is back on track/);
  assert.match(html, /badge success/);
  assert.equal(buttonTag(html, "approve-recovery"), undefined);
});

test("the dependency chain highlights both affected activities and clears after recovery", () => {
  const html = render(Timeline, { journey, recoveries: [recovery] });
  const affected = [
    ...html.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/g),
  ].filter((match) => /\baffected\b/.test(match[1]));
  assert.equal(affected.length, 2);
  assert.match(affected[0][2], /Local seafood table/);
  assert.match(affected[1][2], /Sunset experience/);
  assert.equal((html.match(/Dependency being revalidated/g) ?? []).length, 2);
  const repaired = render(Timeline, {
    journey,
    recoveries: [{ ...recovery, status: "RECOVERED" }],
  });
  assert.doesNotMatch(repaired, /Dependency being revalidated/);
});

test("budget markup keeps estimated, committed and paid amounts visibly distinct", () => {
  const html = render(BudgetCard, { journey });
  const value = (label) =>
    html.match(new RegExp(`<dt>${label}</dt><dd>([^<]+)</dd>`))?.[1];
  assert.match(value("Estimated experiences"), /79\.00/);
  assert.match(value("Confirmed commitments"), /55\.00/);
  assert.match(value("Recorded payments"), /12\.00/);
  assert.match(html, /Commitments are separate from payments/);
  assert.match(html, /Cancellation never implies a refund/);
});

test("request box preserves the request, labels its control, and disables generation while busy", () => {
  const request = "I have $100 and six hours in Zanzibar.";
  const html = render(RequestBox, {
    request,
    setRequest() {},
    onPlan() {},
    busy: true,
  });
  assert.match(html, /aria-label="Describe your trip"/);
  assert.match(html, /I have \$100 and six hours in Zanzibar/);
  assert.match(buttonTag(html, "create-journey"), /disabled/);
  assert.match(html, /Finding your journey/);
  const ready = render(RequestBox, {
    request,
    setRequest() {},
    onPlan() {},
    busy: false,
  });
  assert.doesNotMatch(buttonTag(ready, "create-journey"), /disabled/);
});

test("event feed escapes untrusted provider text and invents no event in its empty state", () => {
  const empty = render(EventFeed, { events: [] });
  assert.match(empty, /Real activity will appear/);
  assert.doesNotMatch(empty, /<time/);
  const html = render(EventFeed, {
    events: [
      {
        id: "event-demo",
        kind: "provider",
        title: "<script>alert(1)</script>",
        detail: "Untrusted provider message",
        created_at: "2026-11-28T07:30:00Z",
      },
    ],
  });
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test("recovered history retains the original experience after itinerary replacement", () => {
  const changed = {
    ...journey,
    activities: journey.activities.map((a) =>
      a.id === "culture"
        ? { ...a, title: "New replacement experience", cost_minor: 2800 }
        : a,
    ),
  };
  const html = render(RecoveryCard, {
    recovery: {
      ...recovery,
      status: "RECOVERED",
      original: {
        title: "Original heritage experience",
        cost_minor: 3500,
        start_time: "2026-11-28T12:00:00+03:00",
        end_time: "2026-11-28T14:00:00+03:00",
      },
    },
    journey: changed,
    api,
  });
  assert.match(html, /Original heritage experience/);
  assert.match(html, /35\.00/);
  assert.doesNotMatch(html, /New replacement experience/);
});
