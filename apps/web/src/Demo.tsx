import { useState } from "react";
import {
  Compass,
  Smartphone,
  LayoutDashboard,
  Radio,
  Check,
  Send,
  RefreshCw,
  MessageSquare,
  ShieldCheck,
  ChevronRight,
} from "lucide-react";
import type { TravelerProps } from "./Traveler";
import {
  Badge,
  Button,
  BudgetCard,
  EventFeed,
  RecoveryCard,
  RequestBox,
  Timeline,
} from "./components";
import JourneyMap from "./JourneyMap";
import { money, time } from "./lib";
import { tokenFor } from "./useSafari";
export default function Demo({
  api,
  journey: j,
  request,
  setRequest,
  plan,
  booking,
}: TravelerProps) {
  const { state } = api;
  const [providerId, setProviderId] = useState(""),
    [sms, setSms] = useState(""),
    [reply, setReply] = useState(""),
    [tab, setTab] = useState("sms"),
    [ussd, setUssd] = useState(""),
    [menu, setMenu] = useState(
      "CON Welcome to SAFARI OS\n1. New requests\n2. Upcoming bookings\n3. Availability\n4. Earnings\n5. Language",
    );
  const recoveries = state.recoveries.filter((r) => r.journey_id === j?.id),
    recovery = recoveries[0];
  const provider =
    state.providers.find((p) => p.id === providerId) ??
    state.providers.find((p) => p.id === j?.activities[0]?.provider_id) ??
    state.providers[0];
  const b =
    state.bookings.find(
      (b) =>
        b.provider_id === provider?.id &&
        b.journey_id === j?.id &&
        ["PENDING_PROVIDER", "CONFIRMED"].includes(b.status),
    ) ??
    state.bookings.find(
      (b) => b.provider_id === provider?.id && b.journey_id === j?.id,
    );
  const ref = b?.reference ?? "";
  const send = async () => {
    if (!provider) return;
    const submitted = sms;
    const result = await api.action(
      "/demo/sms",
      { provider_id: provider.id, text: submitted, event_id: crypto.randomUUID() },
      "ops",
    );
    if (result) {
      setReply(`Recorded locally: ${submitted}`);
      setSms(current => current === submitted ? "" : current);
    }
  };
  const sendUssd = async () => {
    try {
      const t = await tokenFor("ops");
      const r = await fetch("/api/demo/ussd", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${t}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          provider_id: provider?.id,
          text: ussd,
          session_id: "web-" + provider?.id,
        }),
      });
      const result = await r.json();
      if (!r.ok)
        throw new Error(
          typeof result.detail === "string"
            ? result.detail
            : "USSD event failed.",
        );
      setMenu(result.response ?? result.menu ?? JSON.stringify(result));
      await api.refresh();
    } catch (e) {
      api.setError(e instanceof Error ? e.message : "USSD unavailable.");
    }
  };
  return (
    <div className="demo-page">
      <div className="page-intro">
        <div>
          <span className="eyebrow">
            <Radio size={14} />
            ONE NETWORK. EVERY PERSPECTIVE.
          </span>
          <h1>Watch a journey keep working.</h1>
          <p>
            Three experiences. One backend. You’re in control of every step.
          </p>
        </div>
        <span className="demo-mode">
          <span className="live-dot" />
          LOCAL DEMONSTRATION
        </span>
      </div>
      <div className="demo-steps">
        {[
          "Plan your day",
          "Request bookings",
          "Provider YES",
          "Provider CANCEL",
          "Approve replacement",
          "Replacement YES",
        ].map((s, i) => (
          <span key={s}>
            <b>{i + 1}</b>
            {s}
            {i < 5 && <ChevronRight size={13} />}
          </span>
        ))}
      </div>
      <div className="demo-grid">
        <section className="demo-pane">
          <div className="demo-pane-heading">
            <span>
              <Compass size={18} />
              SAFARI Traveler
            </span>
            <small>WEB APP</small>
          </div>
          <div className="demo-pane-content">
            <div className="demo-welcome">
              <span className="eyebrow">KARIBU, TRAVELER</span>
              <h2>
                {j ? `${j.destination}, your way.` : "A little more wonder."}
              </h2>
              <p>Every detail, connected.</p>
            </div>
            <RequestBox
              request={request}
              setRequest={setRequest}
              onPlan={() => void plan()}
              busy={api.busy}
              small
            />
            {j && (
              <>
                <div className="section-title demo-current-journey">
                  <h3>{j.title}</h3>
                  <Badge status={j.status} />
                </div>
                {j.activities.some((a) => a.status === "DRAFT") && (
                  <Button
                    testid="book-journey"
                    disabled={api.busy || !api.online}
                    onClick={booking}
                  >
                    <Send size={15} />
                    Approve & request bookings
                  </Button>
                )}
                {recovery && (
                  <RecoveryCard
                    recovery={recovery}
                    journey={j}
                    api={api}
                    compact
                  />
                )}
                <Timeline journey={j} recoveries={recoveries} compact />
                <BudgetCard journey={j} />
              </>
            )}
          </div>
        </section>
        <section className="demo-pane">
          <div className="demo-pane-heading">
            <span>
              <Smartphone size={18} />
              SAFARI Partner
            </span>
            <small>BASIC PHONE</small>
          </div>
          <div className="demo-pane-content">
            <div className="local-disclosure">
              <MessageSquare size={15} />
              Local test events. This is not the official Africa’s Talking
              simulator.
            </div>
            <label className="provider-select">
              Provider identity
              <select
                data-testid="provider-select"
                value={provider?.id ?? ""}
                onChange={(e) => setProviderId(e.target.value)}
              >
                {state.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="phone-shell">
              <div className="phone-speaker" />
              <div className="phone-screen">
                <div className="phone-status">
                  <strong>SAFARI</strong>
                  <span>▮▮▮ ▰</span>
                </div>
                <div className="phone-tabs">
                  <button
                    className={tab === "sms" ? "active" : ""}
                    onClick={() => setTab("sms")}
                  >
                    SMS
                  </button>
                  <button
                    className={tab === "ussd" ? "active" : ""}
                    onClick={() => setTab("ussd")}
                  >
                    USSD
                  </button>
                </div>
                {tab === "sms" ? (
                  <>
                    <div className="sms-bubble">
                      {b ? (
                        <>
                          <strong>SAFARI OS · DEMO</strong>
                          <p>
                            Booking: {ref}
                            <br />
                            {provider?.name}
                            <br />
                            {b.start_time.slice(0, 10)}
                            <br />
                            {time(b.start_time)} EAT
                            <br />
                            {money(b.cost_minor, b.currency)}
                          </p>
                          <p>
                            YES {ref} to accept
                            <br />
                            NO {ref} to decline
                            <br />
                            CANCEL {ref} to cancel
                          </p>
                          <Badge status={b.status} />
                        </>
                      ) : (
                        <p>
                          No requests for this provider. Create and approve a
                          journey, then select the provider receiving its
                          request.
                        </p>
                      )}
                    </div>
                    {reply && <div className="sms-reply">{reply}</div>}
                    <form
                      className="sms-compose"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void send();
                      }}
                    >
                      <label className="sr-only" htmlFor="sms-command">
                        Provider SMS command
                      </label>
                      <input
                        id="sms-command"
                        data-testid="demo-sms-input"
                        value={sms}
                        onChange={(e) => setSms(e.target.value)}
                        placeholder={ref ? `YES ${ref}` : "YES SF-…"}
                        required
                        maxLength={160}
                      />
                      <button
                        data-testid="demo-sms-send"
                        className="button"
                        disabled={api.busy || !sms.trim()}
                      >
                        <Send size={14} />
                        Send local event
                      </button>
                    </form>
                  </>
                ) : (
                  <>
                    <div className="sms-bubble ussd-output">{menu}</div>
                    <form
                      className="sms-compose"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void sendUssd();
                      }}
                    >
                      <label>
                        Cumulative path
                        <input
                          value={ussd}
                          onChange={(e) => setUssd(e.target.value)}
                          placeholder="e.g. 1*1*1"
                        />
                      </label>
                      <button className="button">Send local USSD event</button>
                    </form>
                  </>
                )}
              </div>
              <div className="phone-dpad">
                <span />
                <i />
                <span />
              </div>
              <div className="phone-keypad">
                {[
                  "1",
                  "2 abc",
                  "3 def",
                  "4 ghi",
                  "5 jkl",
                  "6 mno",
                  "7 pqrs",
                  "8 tuv",
                  "9 wxyz",
                  "*",
                  "0 +",
                  "#",
                ].map((k) => (
                  <button
                    key={k}
                    onClick={() =>
                      tab === "sms"
                        ? setSms((s) => s + k[0])
                        : setUssd((s) => s + k[0])
                    }
                  >
                    {k.split(" ")[0]}
                    <small>{k.split(" ")[1] ?? " "}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="demo-shortcuts">
              <span className="eyebrow">COMMAND SHORTCUTS</span>
              <div>
                {["YES", "CANCEL", "NDIYO", "FUTA"].map((c) => (
                  <button
                    key={c}
                    onClick={() => setSms(`${c} ${ref}`)}
                    disabled={!b}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className="at-credit">
              <small>Production & sandbox adapter for</small>
              <strong>
                africa’s talking<span>•</span>
              </strong>
              <p>
                Real network sends require your API key and an authorized
                sandbox recipient. A configured shortcode enables inbound
                replies.
              </p>
            </div>
          </div>
        </section>
        <section className="demo-pane">
          <div className="demo-pane-heading">
            <span>
              <LayoutDashboard size={18} />
              SAFARI Command
            </span>
            <small>
              <span className="live-dot" />
              SYNCED
            </small>
          </div>
          <div className="demo-pane-content">
            <div className="demo-metrics">
              {[
                { title: "Journeys", n: state.journeys.length },
                {
                  title: "Confirmed",
                  n: state.bookings.filter((b) => b.status === "CONFIRMED")
                    .length,
                },
                {
                  title: "Recovered",
                  n: state.recoveries.filter((r) => r.status === "RECOVERED")
                    .length,
                },
              ].map((m) => (
                <div key={m.title}>
                  <span>{m.title}</span>
                  <strong>{m.n}</strong>
                </div>
              ))}
            </div>
            <JourneyMap journey={j} providers={state.providers} compact />
            <div className="section-title demo-events-title">
              <div>
                <span className="eyebrow">SAFARI INTELLIGENCE</span>
                <h3>Live activity</h3>
              </div>
              <span className="live-dot" />
            </div>
            <EventFeed
              events={state.events.filter((e) => e.journey_id === j?.id)}
              compact
            />
            {j && (
              <div className="demo-checks">
                <h3>
                  <ShieldCheck size={16} />
                  Constraints in the loop
                </h3>
                <dl>
                  <div>
                    <dt>Budget ceiling</dt>
                    <dd>{money(j.budget_minor, j.currency)}</dd>
                  </div>
                  <div>
                    <dt>Estimated plan</dt>
                    <dd>{money(j.budget.estimated_minor, j.currency)}</dd>
                  </div>
                  <div>
                    <dt>Dependency edges</dt>
                    <dd>
                      {j.activities.reduce(
                        (s, a) => s + a.dependencies.length,
                        0,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Recovery</dt>
                    <dd>
                      {recovery?.status === "RECOVERED" ? (
                        <>
                          <Check size={13} />
                          Recovered
                        </>
                      ) : recovery ? (
                        <>
                          <RefreshCw size={13} />
                          In progress
                        </>
                      ) : (
                        "No disruption"
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </section>
      </div>
      <p className="demo-bottom-note">
        <ShieldCheck size={17} />
        The three panels use the same validated booking services. Local events
        are labeled; provider confirmation is explicit. No real money is moved.
      </p>
    </div>
  );
}
