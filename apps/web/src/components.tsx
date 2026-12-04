import { motion } from "framer-motion";
import {
  Compass,
  Check,
  Clock3,
  Route,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  Activity as ActivityIcon,
  Wallet,
  Sparkles,
  SlidersHorizontal,
  LoaderCircle,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AppEvent, Journey, Recovery } from "./types";
import type { Safari } from "./useSafari";
import { money, time, label, isConfirmed, progress } from "./lib";
import { useLabel } from "./Locale";
export const tone = (s: string) =>
  ["CONFIRMED", "COMPLETED", "RECOVERED"].includes(s)
    ? "success"
    : ["CANCELED", "DISRUPTED", "DECLINED", "RECOVERY_FAILED"].includes(s)
      ? "danger"
      : ["PENDING_PROVIDER", "AWAITING_PROVIDER"].includes(s)
        ? "pending"
        : "neutral";
export function Badge({
  status,
  children,
}: {
  status: string;
  children?: ReactNode;
}) {
  const translate = useLabel();
  return (
    <span className={`badge ${tone(status)}`}>
      {isConfirmed(status) ? <Check size={12} /> : null}
      {children ?? translate(label(status))}
    </span>
  );
}
export function Button({
  children,
  onClick,
  disabled = false,
  secondary = false,
  className = "",
  testid,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  secondary?: boolean;
  className?: string;
  testid?: string;
}) {
  return (
    <button
      data-testid={testid}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`button ${secondary ? "secondary" : ""} ${className}`}
    >
      {children}
    </button>
  );
}
export function Empty({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <Compass size={32} />
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </div>
  );
}
export function PageIntro({
  eyebrow,
  title,
  detail,
  actions,
}: {
  eyebrow: string;
  title: string;
  detail: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-intro">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{detail}</p>
      </div>
      {actions}
    </div>
  );
}
export function EventFeed({
  events,
  compact = false,
}: {
  events: AppEvent[];
  compact?: boolean;
}) {
  return (
    <div
      className={`event-feed ${compact ? "compact" : ""}`}
      data-testid="event-feed"
    >
      {events.length ? (
        events.slice(0, compact ? 7 : 40).map((e) => (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            key={e.id}
            className="event"
          >
            <span className="event-icon">
              {/cancel|disrupt|fail/i.test(e.kind) ? (
                <AlertTriangle size={15} />
              ) : /recover/i.test(e.kind) ? (
                <RefreshCw size={15} />
              ) : (
                <ActivityIcon size={15} />
              )}
            </span>
            <div>
              <strong>{e.title}</strong>
              <p>{e.detail}</p>
              <time>{time(e.created_at)} EAT</time>
            </div>
          </motion.div>
        ))
      ) : (
        <p className="muted no-events">
          Real activity will appear as you plan and coordinate your journey.
        </p>
      )}
    </div>
  );
}
export function BudgetCard({ journey }: { journey: Journey }) {
  const b = journey.budget;
  return (
    <section className="card budget-card">
      <div className="section-title">
        <h3>Your journey, in balance</h3>
        <Wallet size={18} />
      </div>
      <div className="budget-main">
        <strong>{money(b.estimated_minor, journey.currency)}</strong>
        <span>of {money(journey.budget_minor, journey.currency)} budget</span>
      </div>
      <div className="budget-track">
        <motion.div
          initial={{ width: 0 }}
          animate={{
            width: `${Math.min(100, (b.estimated_minor / journey.budget_minor) * 100)}%`,
          }}
        />
      </div>
      <dl className="budget-details">
        <div>
          <dt>Estimated experiences</dt>
          <dd>{money(b.estimated_minor, journey.currency)}</dd>
        </div>
        <div>
          <dt>Confirmed commitments</dt>
          <dd>{money(b.committed_minor, journey.currency)}</dd>
        </div>
        <div>
          <dt>Recorded payments</dt>
          <dd>{money(b.paid_minor, journey.currency)}</dd>
        </div>
        <div>
          <dt>Unallocated estimate</dt>
          <dd>
            {money(journey.budget_minor - b.estimated_minor, journey.currency)}
          </dd>
        </div>
      </dl>
      <p className="fine">
        Commitments are separate from payments. Cancellation never implies a
        refund.
      </p>
    </section>
  );
}
export function Timeline({
  journey,
  compact = false,
  recoveries = [],
}: {
  journey: Journey;
  compact?: boolean;
  recoveries?: Recovery[];
}) {
  const affected = new Set(
    recoveries
      .filter((r) => !["RECOVERED", "RECOVERY_FAILED"].includes(r.status))
      .flatMap((r) => r.affected_activity_ids),
  );
  return (
    <div
      className={`timeline ${compact ? "compact" : ""}`}
      data-testid="journey-timeline"
    >
      {journey.activities.map((a, i) => (
        <motion.article
          layout
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          key={a.id}
          className={`timeline-row ${tone(a.status)} ${affected.has(a.id) ? "affected" : ""}`}
        >
          <div className="timeline-time">
            <strong>{time(a.start_time)}</strong>
            <span>{time(a.end_time)}</span>
          </div>
          <div className="timeline-track">
            <span>{isConfirmed(a.status) ? <Check size={13} /> : i + 1}</span>
          </div>
          <div className="timeline-body">
            <div className="activity-heading">
              <span className="eyebrow">{a.category}</span>
              <Badge status={a.status} />
            </div>
            <h3>{a.title}</h3>
            <div className="activity-meta">
              <span>
                <Clock3 size={13} />
                {Math.round(
                  (new Date(a.end_time).getTime() -
                    new Date(a.start_time).getTime()) /
                    60000,
                )}{" "}
                min
              </span>
              <span>{money(a.cost_minor, journey.currency)}</span>
              {a.booking_reference && <span>{a.booking_reference}</span>}
            </div>
            {!compact && <p>{a.explanation}</p>}
            {affected.has(a.id) && (
              <span className="affected-note">
                Dependency being revalidated
              </span>
            )}
            {!compact && i < journey.activities.length - 1 && (
              <div className="transfer">
                <Route size={12} />
                {a.transport_minutes ?? 15} min transfer buffer · demo estimate
              </div>
            )}
          </div>
        </motion.article>
      ))}
    </div>
  );
}
export function RequestBox({
  request,
  setRequest,
  onPlan,
  busy,
  small = false,
}: {
  request: string;
  setRequest: (v: string) => void;
  onPlan: () => void;
  busy: boolean;
  small?: boolean;
}) {
  return (
    <div className={`request-box ${small ? "small" : ""}`}>
      <div className="request-label">
        <Sparkles size={17} />
        <span>Your adventure starts with a thought</span>
        <span className="language-chip">EN / SW</span>
      </div>
      <textarea
        data-testid="request-input"
        aria-label="Describe your trip"
        value={request}
        onChange={(e) => setRequest(e.target.value)}
        placeholder="I have $100 and six hours in Zanzibar. I want culture, local food, and a sunset…"
        rows={small ? 3 : 2}
      />
      <div className="request-footer">
        <span>
          <SlidersHorizontal size={14} />
          Time, budget, interests. Make it yours.
        </span>
        <Button
          testid="create-journey"
          onClick={onPlan}
          disabled={busy || request.trim().length < 5}
        >
          {busy ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <Sparkles size={16} />
          )}{" "}
          {busy ? "Finding your journey…" : "Plan my journey"}
        </Button>
      </div>
    </div>
  );
}
export function RecoveryCard({
  recovery: r,
  journey: j,
  api,
  compact = false,
}: {
  recovery: Recovery;
  journey?: Journey;
  api: Safari;
  compact?: boolean;
}) {
  const o = r.options[0],
    original = r.original ?? j?.activities.find((a) => a.id === r.activity_id),
    step = progress(r.status);
  return (
    <motion.section
      layout
      className={`card recovery-card ${compact ? "compact" : ""}`}
      data-testid="recovery-card"
    >
      <div className="section-title">
        <span className="recovery-title">
          <RefreshCw size={19} />
          <strong>
            {r.status === "RECOVERED"
              ? "Your journey is back on track"
              : "A change of plan. Still a great day."}
          </strong>
        </span>
        <Badge status={r.status} />
      </div>
      <p>{r.reason}</p>
      <div className="recovery-steps">
        {[
          "Detected",
          "Validated",
          "Your approval",
          "Requested",
          "Provider",
          "Recovered",
        ].map((s, i) => (
          <span key={s} className={step >= i ? "done" : ""}>
            <i>{step > i ? <Check size={10} /> : i + 1}</i>
            {!compact && s}
          </span>
        ))}
      </div>
      {o && (
        <>
          <div className="replacement-compare">
            <div>
              <span className="eyebrow">Original experience</span>
              <strong>{original?.title ?? "Disrupted activity"}</strong>
              <span>{original && money(original.cost_minor, j?.currency)}</span>
            </div>
            <div>
              <span className="eyebrow">Proposed replacement</span>
              <strong>{o.provider_name}</strong>
              <span>
                {money(o.cost_minor, j?.currency)} · {time(o.start_time)}
              </span>
            </div>
          </div>
          <p className="recommendation">
            <ShieldCheck size={17} />
            {o.explanation}
          </p>
          <div className="recovery-facts">
            <span>
              {o.savings_minor >= 0 ? "Saves" : "Adds"}{" "}
              {money(Math.abs(o.savings_minor), j?.currency)}
            </span>
            <span>
              {o.delay_minutes
                ? `${o.delay_minutes} min schedule change`
                : "Fits your existing schedule"}
            </span>
            <span>{r.affected_activity_ids.length} dependencies checked</span>
          </div>
        </>
      )}
      {["AWAITING_TRAVELER_APPROVAL", "OPTIONS_AVAILABLE"].includes(
        r.status,
      ) && (!api.state.user || api.state.user.role === "traveler") && (
        <div className="button-row">
          <Button
            testid="approve-recovery"
            disabled={api.busy || !api.online}
            onClick={() =>
              void api.action(
                `/recovery/${r.id}/approve`,
                { approved: true, authorized: true },
                "traveler",
              )
            }
          >
            <Check size={16} />
            Approve replacement request
          </Button>
          <Button
            testid="reject-recovery"
            secondary
            disabled={api.busy}
            onClick={() =>
              void api.action(
                `/recovery/${r.id}/approve`,
                { approved: false },
                "traveler",
              )
            }
          >
            Keep this slot open
          </Button>
        </div>
      )}
      {r.status === "AWAITING_PROVIDER" && (
        <p className="inline-notice">
          <Clock3 size={15} />
          Request sent. Waiting for the provider’s confirmation.
        </p>
      )}
      {!o && (
        <p className="inline-notice">
          No feasible replacement available. No new booking has been made.
        </p>
      )}
    </motion.section>
  );
}
export function JourneySwitcher({
  journeys,
  id,
  change,
}: {
  journeys: Journey[];
  id: string;
  change: (id: string) => void;
}) {
  return journeys.length > 1 ? (
    <label className="journey-switch">
      Journey{" "}
      <select
        aria-label="Select journey"
        value={id}
        onChange={(e) => change(e.target.value)}
      >
        {journeys.map((j) => (
          <option key={j.id} value={j.id}>
            {j.title} · {j.date} · {j.id.slice(0, 5)}
          </option>
        ))}
      </select>
    </label>
  ) : null;
}
