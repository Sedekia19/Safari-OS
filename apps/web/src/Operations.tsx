import { useState } from "react";
import {
  Users,
  MessageSquare,
  Check,
  Clock3,
  CalendarDays,
  RefreshCw,
  Radio,
  Wallet,
  ShieldCheck,
  Building2,
  Settings,
  ArrowUpRight,
  Activity,
} from "lucide-react";
import type { Page } from "./App";
import type { Safari } from "./useSafari";
import {
  Badge,
  Button,
  Empty,
  EventFeed,
  PageIntro,
  RecoveryCard,
} from "./components";
import { money, time } from "./lib";
export default function Operations({
  page,
  api,
  providerId,
  setProviderId,
  navigate,
}: {
  page: Page;
  api: Safari;
  providerId: string;
  setProviderId: (id: string) => void;
  navigate: (p: Page) => void;
}) {
  const { state } = api;
  const [selectedTab, setSelectedTab] = useState("bookings");
  const provider =
    state.providers.find((p) => p.id === providerId) ?? state.providers[0];
  if (page === "recovery")
    return (
      <>
        <PageIntro
          eyebrow="SELF-HEALING TOURISM"
          title="Keep the journey working."
          detail="A disruption starts a workflow. Your approval keeps the choice in your hands."
          actions={
            <Button onClick={() => navigate("demo")}>
              <Radio size={16} />
              Open demo studio
            </Button>
          }
        />
        {state.recoveries.length ? (
          state.recoveries.map((r) => (
            <RecoveryCard
              key={r.id}
              recovery={r}
              journey={state.journeys.find((j) => j.id === r.journey_id)}
              api={api}
            />
          ))
        ) : (
          <Empty
            title="A little peace of mind"
            detail="No recovery workflows yet. A provider cancellation on a confirmed reservation will evaluate alternatives, downstream dependencies, budget, and time."
          />
        )}
        <section className="card">
          <div className="section-title">
            <h2>Recovery & coordination history</h2>
            <span className="inline muted">
              <Activity size={15} />
              Database events
            </span>
          </div>
          <EventFeed events={state.events} />
        </section>
      </>
    );
  if (page === "partner") {
    const bookings = state.bookings.filter(
      (b) => b.provider_id === provider?.id,
    );
    return (
      <>
        <PageIntro
          eyebrow="SAFARI PARTNER"
          title="Extraordinary hosting. Simply connected."
          detail="Manage the same requests you can accept by SMS or USSD."
          actions={
            <label className="provider-select">
              Demonstration provider identity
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
          }
        />
        {provider && (
          <section className="card partner-profile">
            <div className="provider-monogram">
              <Building2 size={31} />
            </div>
            <div>
              <span className="eyebrow">
                FICTIONAL DEMO PROVIDER · {provider.destination}
              </span>
              <h2>{provider.name}</h2>
              <p>{provider.description}</p>
              <span className="muted">
                {provider.languages.join(" · ")} · Capacity {provider.capacity}{" "}
                · {provider.duration_minutes} minutes
              </span>
            </div>
            <div className="provider-rate">
              <Badge
                status={provider.available ? "AVAILABLE" : "UNAVAILABLE"}
              />
              <strong>{money(provider.price_minor, provider.currency)}</strong>
              <Button
                secondary
                disabled={api.busy}
                onClick={() =>
                  void api.action(
                    `/providers/${provider.id}/availability`,
                    { available: !provider.available },
                    "provider",
                    provider.id,
                    "PATCH",
                  )
                }
              >
                {provider.available
                  ? "Pause new requests"
                  : "Accept new requests"}
              </Button>
            </div>
          </section>
        )}
        <div className="stat-grid">
          {[
            {
              icon: MessageSquare,
              title: "New requests",
              n: bookings.filter((b) => b.status === "PENDING_PROVIDER").length,
            },
            {
              icon: Check,
              title: "Confirmed bookings",
              n: bookings.filter((b) => b.status === "CONFIRMED").length,
            },
            {
              icon: CalendarDays,
              title: "Completed bookings",
              n: bookings.filter((b) => b.status === "COMPLETED").length,
            },
          ].map(({ icon: Icon, title, n }) => (
            <div className="stat-card" key={title}>
              <Icon size={20} />
              <strong>{n}</strong>
              <span>{title}</span>
            </div>
          ))}
        </div>
        <div className="section-title">
          <h2>Your booking desk</h2>
          <span className="muted">Provider-scoped access</span>
        </div>
        {bookings.length ? (
          bookings.map((b) => (
            <section className="card provider-booking" key={b.id}>
              <div>
                <span className="eyebrow">{b.reference}</span>
                <h3>{provider?.name}</h3>
                <p>
                  {b.start_time.slice(0, 10)} · {time(b.start_time)}–
                  {time(b.end_time)} EAT · {money(b.cost_minor, b.currency)}
                </p>
                <Badge status={b.status} />
              </div>
              <div className="button-row">
                {b.status === "PENDING_PROVIDER" && (
                  <>
                    <Button
                      secondary
                      disabled={api.busy}
                      onClick={() =>
                        void api.action(
                          `/bookings/${b.id}/respond`,
                          { action: "decline" },
                          "provider",
                          provider?.id,
                        )
                      }
                    >
                      Decline
                    </Button>
                    <Button
                      disabled={api.busy}
                      onClick={() =>
                        void api.action(
                          `/bookings/${b.id}/respond`,
                          { action: "accept" },
                          "provider",
                          provider?.id,
                        )
                      }
                    >
                      <Check size={15} />
                      Accept request
                    </Button>
                  </>
                )}
                {b.status === "CONFIRMED" && (
                  <Button
                    secondary
                    disabled={api.busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Cancel this confirmed demonstration booking and evaluate recovery?",
                        )
                      )
                        void api.action(
                          `/bookings/${b.id}/respond`,
                          { action: "cancel" },
                          "provider",
                          provider?.id,
                        );
                    }}
                  >
                    Cancel booking
                  </Button>
                )}
              </div>
            </section>
          ))
        ) : (
          <Empty
            title="Ready for the next connection"
            detail="This provider has no requests yet. Create and approve an itinerary in the traveler workspace."
          />
        )}
        <section className="card sms-explainer">
          <MessageSquare size={25} />
          <div>
            <h3>Good hospitality doesn’t need a smartphone.</h3>
            <p>
              Reply <code>YES reference</code> / <code>NDIYO reference</code> to
              accept. Decline with <code>NO</code> / <code>HAPANA</code>. Cancel
              a confirmed booking with <code>CANCEL</code> / <code>FUTA</code>.
              Real network messages require a configured Africa’s Talking
              shortcode.
            </p>
          </div>
        </section>
      </>
    );
  }
  const pending = state.bookings.filter(
      (b) => b.status === "PENDING_PROVIDER",
    ).length,
    confirmed = state.bookings.filter((b) => b.status === "CONFIRMED").length,
    recovered = state.recoveries.filter((r) => r.status === "RECOVERED").length;
  const sms = state.integrations.sms as
    { mode?: string; configured?: boolean } | undefined;
  return (
    <>
      <PageIntro
        eyebrow="SAFARI COMMAND · THE CONNECTED VIEW"
        title="Every journey. In harmony."
        detail="The people, plans, and decisions that keep the network moving."
        actions={
          <Button onClick={() => navigate("demo")}>
            <Radio size={16} />
            Live demo studio
          </Button>
        }
      />
      <div className="command-links">
        <button
          className={selectedTab === "bookings" ? "active" : ""}
          onClick={() => setSelectedTab("bookings")}
        >
          <CalendarDays size={16} />
          Overview
        </button>
        <button onClick={() => navigate("recovery")}>
          <RefreshCw size={16} />
          Recovery center
        </button>
        <button
          className={selectedTab === "messages" ? "active" : ""}
          onClick={() => setSelectedTab("messages")}
        >
          <MessageSquare size={16} />
          Communications
        </button>
        <button onClick={() => navigate("settings")}>
          <Settings size={16} />
          Integrations
        </button>
      </div>
      <div className="stat-grid four">
        {[
          {
            icon: Users,
            title: "Active journeys",
            n: state.metrics.active_journeys ?? state.journeys.length,
          },
          { icon: Clock3, title: "Pending bookings", n: pending },
          { icon: Check, title: "Confirmed bookings", n: confirmed },
          { icon: RefreshCw, title: "Recovered journeys", n: recovered },
        ].map(({ icon: Icon, title, n }) => (
          <div className="stat-card" key={title}>
            <Icon size={20} />
            <strong>{n}</strong>
            <span>{title}</span>
            <small>From persisted records</small>
          </div>
        ))}
      </div>
      {selectedTab === "messages" ? (
        <section className="card">
          <div className="section-title">
            <h2>Communication history</h2>
            <Badge status="LOCAL">{sms?.mode ?? "local"} mode</Badge>
          </div>
          {(state.communications ?? state.communication_events ?? []).length ? (
            (state.communications ?? state.communication_events ?? []).map(
              (m) => (
                <div className="communication-row" key={m.id}>
                  <MessageSquare size={18} />
                  <p>{m.body ?? m.text}</p>
                  <Badge status={m.status} />
                </div>
              ),
            )
          ) : (
            <p className="muted">
              Booking requests create actual outbox records here. Local records
              never claim telecom delivery.
            </p>
          )}
        </section>
      ) : (
        <div className="operation-grid">
          <section className="card">
            <div className="section-title">
              <h2>Live journeys</h2>
              <span className="inline muted">
                <span className="live-dot" />
                2-second sync
              </span>
            </div>
            {state.journeys.length ? (
              state.journeys.map((j) => (
                <button
                  className="operation-journey"
                  key={j.id}
                  onClick={() => navigate("journey")}
                >
                  <span className="journey-avatar">
                    <CalendarDays size={20} />
                  </span>
                  <div>
                    <strong>{j.title}</strong>
                    <small>
                      {j.destination} · {j.date}
                    </small>
                  </div>
                  <Badge status={j.status} />
                  <ArrowUpRight size={16} />
                </button>
              ))
            ) : (
              <Empty
                title="Your network is ready"
                detail="Create your first journey to see real activity."
              />
            )}
          </section>
          <section className="card network-health">
            <div className="section-title">
              <h2>Network health</h2>
              <ShieldCheck size={18} />
            </div>
            <dl>
              <div>
                <dt>Demo providers</dt>
                <dd>{state.providers.length}</dd>
              </div>
              <div>
                <dt>Active recovery workflows</dt>
                <dd>
                  {
                    state.recoveries.filter(
                      (r) =>
                        !["RECOVERED", "RECOVERY_FAILED"].includes(r.status),
                    ).length
                  }
                </dd>
              </div>
              <div>
                <dt>Communication mode</dt>
                <dd>{sms?.mode ?? "local"}</dd>
              </div>
              <div>
                <dt>Payment mode</dt>
                <dd>Demo ledger</dd>
              </div>
            </dl>
            <p className="fine">
              <Wallet size={14} />
              Bookings are commitments, not recorded revenue. No dashboard
              values are randomized.
            </p>
          </section>
        </div>
      )}
      <section className="card">
        <div className="section-title">
          <div>
            <span className="eyebrow">SAFARI INTELLIGENCE</span>
            <h2>Live coordination activity</h2>
          </div>
          <span className="inline muted">
            <span className="live-dot" />
            Real application events
          </span>
        </div>
        <EventFeed events={state.events} />
      </section>
    </>
  );
}
