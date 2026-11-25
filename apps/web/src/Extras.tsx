import { useEffect, useState } from "react";
import {
  Leaf,
  ShieldCheck,
  MapPin,
  Check,
  Plus,
  AlertTriangle,
  Phone,
  Globe2,
  MessageSquare,
  Settings,
  Database,
  Wifi,
  Wallet,
} from "lucide-react";
import type { Journey, AppState } from "./types";
import type { Safari } from "./useSafari";
import { tokenFor } from "./useSafari";
import { PageIntro, Button, Badge, Empty } from "./components";
import { money, time } from "./lib";
interface ImpactData {
  businesses_supported: number;
  recorded_spending: Record<string, number>;
  community_owned_spending: Record<string, number>;
  local_guide_and_food_spending: Record<string, number>;
  explanation: string;
  records: {
    id: string;
    provider_id: string;
    amount_minor: number;
    currency: string;
  }[];
}
interface Payment {
  id: string;
  booking_id: string;
  amount_minor: number;
  currency: string;
  reference: string;
  status: string;
  mode: string;
}
interface Contact {
  id: string;
  name: string;
  phone: string;
}
interface Incident {
  id: string;
  status: string;
  message: string;
  created_at: string;
}
interface SafetyData {
  contacts: Contact[];
  incidents: Incident[];
  directory_notice: string;
}
export default function Extras({
  page,
  api,
  journey,
}: {
  page: string;
  api: Safari;
  journey?: Journey;
}) {
  if (page === "impact") return <Impact api={api} />;
  if (page === "safety") return <Safety api={api} journey={journey} />;
  return <System api={api} journey={journey} />;
}
function Impact({ api }: { api: Safari }) {
  const s = api.state as AppState & {
      impact?: ImpactData;
      payments?: Payment[];
    },
    i = s.impact,
    paid = new Set(s.payments?.map((p) => p.booking_id));
  return (
    <>
      <PageIntro
        eyebrow="THE GOOD YOUR JOURNEY LEAVES BEHIND"
        title="Small connections. Meaningful impact."
        detail="A transparent passport of recorded local spending. No invented outcomes."
      />
      <div className="impact-hero">
        <span className="impact-symbol">
          <Leaf size={42} />
        </span>
        <div>
          <span className="eyebrow">YOUR COMMUNITY IMPACT PASSPORT</span>
          <h2>
            {i?.businesses_supported
              ? `Your journey supported ${i.businesses_supported} participating businesses.`
              : "Your next journey can start a local connection."}
          </h2>
          <p>
            Only recorded transactions and documented provider attributes count.
            This workspace records fictional demonstration spending.
          </p>
        </div>
      </div>
      <div className="stat-grid impact-stats">
        <div className="stat-card">
          <strong>{i?.businesses_supported ?? 0}</strong>
          <span>Participating businesses supported</span>
        </div>
        {[
          ["Recorded spending", i?.recorded_spending],
          ["Community-owned businesses", i?.community_owned_spending],
          ["Local guides & food", i?.local_guide_and_food_spending],
        ].map(([title, totals]) => (
          <div className="stat-card" key={String(title)}>
            <strong>
              {totals && Object.entries(totals).length
                ? Object.entries(totals)
                    .map(([c, n]) => money(n as number, c))
                    .join(" / ")
                : money(0)}
            </strong>
            <span>{String(title)}</span>
          </div>
        ))}
      </div>
      <section className="card">
        <div className="section-title">
          <h2>The record behind the story</h2>
          <Badge status="DRAFT">Demo ledger · no money movement</Badge>
        </div>
        {i?.records?.length ? (
          <div className="impact-records">
            {i.records.map((r) => (
              <div key={r.id}>
                <Leaf size={18} />
                <strong>
                  {s.providers.find((p) => p.id === r.provider_id)?.name ??
                    "Participating business"}
                </strong>
                <span>{money(r.amount_minor, r.currency)}</span>
              </div>
            ))}
          </div>
        ) : (
          <Empty
            title="Your passport is waiting for its first entry"
            detail="A confirmed reservation is not spending. Record an authorized demonstration payment below to see the calculation."
          />
        )}
        <p className="fine">
          {i?.explanation ??
            "No carbon savings, jobs created, or conservation benefits are inferred."}
        </p>
      </section>
      <section className="card">
        <div className="section-title">
          <h3>Demonstrate the recorded-spending flow</h3>
          <Wallet size={19} />
        </div>
        <p>
          Each action records a fictional payment against a confirmed booking.
          No payment service is called and no real money moves.
        </p>
        <div className="payment-list">
          {s.bookings
            .filter((b) => b.status === "CONFIRMED" && !paid.has(b.id))
            .map((b) => (
              <div key={b.id}>
                <div>
                  <strong>
                    {s.providers.find((p) => p.id === b.provider_id)?.name}
                  </strong>
                  <small>
                    {b.reference} · {money(b.cost_minor, b.currency)}
                  </small>
                </div>
                <Button
                  secondary
                  disabled={api.busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Record a fictional demo payment for this confirmed booking? No real money will move.",
                      )
                    )
                      void api.action(
                        "/payments/demo",
                        {
                          booking_id: b.id,
                          authorized: true,
                          idempotency_key: `demo-payment-${b.id}`,
                        },
                        "traveler",
                      );
                  }}
                >
                  Record demo payment
                </Button>
              </div>
            ))}
        </div>
      </section>
    </>
  );
}
function Safety({ api, journey }: { api: Safari; journey?: Journey }) {
  const [data, setData] = useState<SafetyData>({
      contacts: [],
      incidents: [],
      directory_notice: "No verified local emergency directory is configured.",
    }),
    [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [consent, setConsent] = useState(false),
    [prepare, setPrepare] = useState(false),
    [message, setMessage] = useState(
      "I need assistance with my journey. Please contact me.",
    ),
    [ids, setIds] = useState<string[]>([]),
    [location, setLocation] = useState<{ lat: number; lng: number } | null>(
      null,
    ),
    [result, setResult] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    void tokenFor("traveler")
      .then((t) =>
        fetch("/api/safety", { headers: { Authorization: `Bearer ${t}` } }),
      )
      .then(async (r) => {
        if (!r.ok) throw new Error("Safety records could not be loaded.");
        const d = await r.json();
        if (live) setData(d);
      })
      .catch((e) => api.setError(String(e)));
    return () => {
      live = false;
    };
  }, [revision]);
  async function add() {
    const r = await api.action(
      "/safety/contacts",
      { name, phone, consent: true },
      "traveler",
    );
    if (r) {
      setName("");
      setPhone("");
      setConsent(false);
      setRevision((x) => x + 1);
    }
  }
  async function send() {
    const r = await api.action(
      "/safety/incidents",
      {
        journey_id: journey?.id ?? null,
        message,
        location,
        authorized: true,
        contact_ids: ids,
      },
      "traveler",
    );
    if (r) {
      setResult(
        ids.length
          ? "Assistance incident recorded. Selected contact messages queued; delivery remains pending until confirmed."
          : "Assistance incident recorded. No contacts selected, so no notifications were queued.",
      );
      setPrepare(false);
      setRevision((x) => x + 1);
    }
  }
  return (
    <>
      <PageIntro
        eyebrow="PEACE OF MIND, WITHOUT SURVEILLANCE"
        title="We’re here for the unexpected."
        detail="Trusted people. Clear information. You stay in control."
      />
      <div className="safety-layout">
        <div>
          <section className="card assistance-card">
            <ShieldCheck size={32} />
            <h2>Need a little help?</h2>
            <p>
              Prepare an assistance message for your consented contacts. You
              choose whether to share your browser location.
            </p>
            <p className="inline-notice">
              <AlertTriangle size={16} />
              This does not dispatch emergency services. In an immediate
              emergency, contact local authorities through a verified channel.
            </p>
            {!prepare ? (
              <Button onClick={() => setPrepare(true)}>
                Prepare assistance request
              </Button>
            ) : (
              <div className="assistance-form">
                <label>
                  Your message
                  <textarea
                    aria-label="Assistance message"
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    maxLength={500}
                  />
                </label>
                <strong>Notify these consented contacts</strong>
                {data.contacts.map((c) => (
                  <label className="checkbox" key={c.id}>
                    <input
                      type="checkbox"
                      checked={ids.includes(c.id)}
                      onChange={(e) =>
                        setIds((v) =>
                          e.target.checked
                            ? [...v, c.id]
                            : v.filter((id) => id !== c.id),
                        )
                      }
                    />
                    {c.name} · {c.phone}
                  </label>
                ))}
                {!data.contacts.length && (
                  <p>
                    No trusted contacts saved. You can create an incident
                    without sending notifications.
                  </p>
                )}
                <Button
                  secondary
                  onClick={() => {
                    if (!navigator.geolocation) {
                      setResult(
                        "This browser does not support location sharing.",
                      );
                      return;
                    }
                    navigator.geolocation.getCurrentPosition(
                      (p) =>
                        setLocation({
                          lat: p.coords.latitude,
                          lng: p.coords.longitude,
                        }),
                      (e) => setResult(`Location not shared: ${e.message}`),
                      { timeout: 10000, enableHighAccuracy: false },
                    );
                  }}
                >
                  <MapPin size={15} />
                  {location
                    ? "Location attached"
                    : "Optionally share my location"}
                </Button>
                {location && (
                  <p>
                    {location.lat.toFixed(4)}, {location.lng.toFixed(4)}{" "}
                    <button
                      className="text-button"
                      onClick={() => setLocation(null)}
                    >
                      Remove
                    </button>
                  </p>
                )}
                <div className="button-row">
                  <Button
                    disabled={api.busy || message.length < 3}
                    onClick={() => void send()}
                  >
                    {ids.length
                      ? "Send approved assistance alert"
                      : "Record assistance incident"}
                  </Button>
                  <Button secondary onClick={() => setPrepare(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            {result && (
              <p className="inline-notice" role="status">
                {result}
              </p>
            )}
          </section>
          <section className="card">
            <h3>Assistance history</h3>
            {data.incidents.length ? (
              data.incidents.map((i) => (
                <div className="incident" key={i.id}>
                  <div>
                    <Badge status={i.status} />
                    <p>{i.message}</p>
                    <small>{time(i.created_at)} EAT</small>
                  </div>
                  {i.status === "OPEN" && (
                    <Button
                      secondary
                      disabled={api.busy}
                      onClick={() =>
                        void api
                          .action(
                            `/safety/incidents/${i.id}/resolve`,
                            {},
                            "traveler",
                          )
                          .then((r) => {
                            if (r) setRevision((x) => x + 1);
                          })
                      }
                    >
                      <Check size={14} />
                      Resolve
                    </Button>
                  )}
                </div>
              ))
            ) : (
              <p className="muted">No assistance incidents recorded.</p>
            )}
          </section>
        </div>
        <aside>
          <section className="card">
            <div className="section-title">
              <h3>Your trusted circle</h3>
              <Phone size={18} />
            </div>
            {data.contacts.map((c) => (
              <div className="contact" key={c.id}>
                <span className="avatar">
                  {c.name.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <strong>{c.name}</strong>
                  <small>{c.phone}</small>
                </div>
              </div>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void add();
              }}
              className="contact-form"
            >
              <label>
                Contact name
                <input
                  required
                  aria-label="Contact name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                />
              </label>
              <label>
                Phone in international format
                <input
                  required
                  aria-label="Trusted contact phone"
                  placeholder="+255…"
                  pattern="\+[1-9][0-9]{7,14}"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  required
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                This person has agreed to receive my assistance alerts.
              </label>
              <button
                className="button secondary"
                disabled={api.busy || !consent}
                type="submit"
              >
                <Plus size={15} />
                Save trusted contact
              </button>
            </form>
          </section>
          <section className="card">
            <h3>Verified emergency information</h3>
            <p>{data.directory_notice}</p>
            <span className="badge neutral">
              No unverified phone numbers shown
            </span>
          </section>
        </aside>
      </div>
    </>
  );
}
function System({ api, journey }: { api: Safari; journey?: Journey }) {
  const [text, setText] = useState(
      "Can we start the tour thirty minutes later?",
    ),
    [translated, setTranslated] = useState(""),
    [mode, setMode] = useState("");
  async function translate() {
    try {
      const t = await tokenFor("traveler"),
        r = await fetch("/api/ai/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${t}`,
          },
          body: JSON.stringify({ text, target_language: "sw" }),
        }),
        d = await r.json();
      if (!r.ok) throw new Error(d.detail);
      setTranslated(d.translated);
      setMode(d.mode);
    } catch (e) {
      api.setError(String(e));
    }
  }
  return (
    <>
      <PageIntro
        eyebrow="CLEAR ABOUT EVERY CONNECTION"
        title="Your system, without the mystery."
        detail="Integration configuration is server-side. No secret keys are exposed to the browser."
      />
      <div className="integration-grid">
        {Object.entries(api.state.integrations).map(([name, value]) => (
          <section className="card integration-card" key={name}>
            <span className="integration-icon">
              {name === "sms" ? (
                <MessageSquare />
              ) : name === "database" ? (
                <Database />
              ) : name === "payments" ? (
                <Wallet />
              ) : name === "maps" ? (
                <MapPin />
              ) : (
                <Settings />
              )}
            </span>
            <h3>{name.toUpperCase()}</h3>
            {value && typeof value === "object" ? (
              Object.entries(value).map(([key, v]) => (
                <p key={key}>
                  <span>{key.replaceAll("_", " ")}</span>
                  <strong>
                    {typeof v === "boolean"
                      ? v
                        ? "Configured"
                        : "Not configured"
                      : String(v)}
                  </strong>
                </p>
              ))
            ) : (
              <p>{String(value)}</p>
            )}
          </section>
        ))}
      </div>
      <div className="concierge-layout">
        <section className="card">
          <div className="section-title">
            <h3>English ↔ Kiswahili language bridge</h3>
            <Globe2 size={20} />
          </div>
          <p>
            Try the verified sample phrase below. Free-form translation needs a
            configured LLM. Translating a modification request never changes a
            booking.
          </p>
          <label>
            Original message
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Message to translate"
              maxLength={1000}
            />
          </label>
          <Button secondary onClick={() => void translate()}>
            Preview Kiswahili translation
          </Button>
          {translated && (
            <div className="translation-result">
              <span className="eyebrow">KISWAHILI · {mode}</span>
              <p>{translated}</p>
              <span className="fine">No booking has been modified.</span>
              {journey && (
                <Button
                  disabled={api.busy}
                  onClick={() =>
                    void api.action(
                      "/messages",
                      {
                        journey_id: journey.id,
                        provider_id: journey.activities[0].provider_id,
                        text,
                        target_language: "sw",
                        translate: true,
                        authorized: true,
                        idempotency_key: crypto.randomUUID(),
                      },
                      "traveler",
                    )
                  }
                >
                  Approve & send provider message
                </Button>
              )}
            </div>
          )}
        </section>
        <section className="card">
          <Wifi size={23} />
          <h3>Take the essentials with you.</h3>
          <p>
            In a production build, the service worker caches the application
            shell. Your last synchronized traveler itinerary is saved in this
            browser with a synchronization time. Live booking and AI need
            connectivity.
          </p>
          <Button
            secondary
            onClick={() => {
              localStorage.removeItem("safari-itinerary-v1");
              api.setError(
                "Saved itinerary removed from this browser. The next synchronization will save a current snapshot.",
              );
            }}
          >
            Clear saved itinerary
          </Button>
          <p className="fine">
            Use your own device for offline storage. Demo role selection is for
            local testing; production identity requires configured Supabase
            authentication and enrolled memberships.
          </p>
        </section>
      </div>
    </>
  );
}
