import { useEffect, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  Compass,
  Sparkles,
  Route,
  CalendarDays,
  Leaf,
  Users,
  LayoutDashboard,
  RefreshCw,
  Play,
  ShieldCheck,
  Settings,
  ChevronDown,
  Menu,
  X,
  Globe2,
  Bell,
  WifiOff,
  AlertTriangle,
  CircleCheck,
  LoaderCircle,
} from "lucide-react";
import type { Role } from "./types";
import { useSafari } from "./useSafari";
import {
  authorizedPage,
  productionAuth,
  authConfiguration,
} from "./authSession";
import { defaultPrompt, time } from "./lib";
import { EventFeed } from "./components";
import Traveler from "./Traveler";
import Operations from "./Operations";
import Demo from "./Demo";
import Extras from "./Extras";
export type Page =
  | "explore"
  | "concierge"
  | "journey"
  | "bookings"
  | "impact"
  | "safety"
  | "partner"
  | "command"
  | "recovery"
  | "demo"
  | "settings";
const pages: Page[] = [
  "explore",
  "concierge",
  "journey",
  "bookings",
  "impact",
  "safety",
  "partner",
  "command",
  "recovery",
  "demo",
  "settings",
];
const nav: [Page, string, typeof Compass][] = [
  ["explore", "Explore", Compass],
  ["concierge", "AI Concierge", Sparkles],
  ["journey", "My journey", Route],
  ["bookings", "Bookings", CalendarDays],
  ["impact", "Impact passport", Leaf],
];
const titles: Record<Page, string> = {
  explore: "Explore",
  concierge: "AI Concierge",
  journey: "My journey",
  bookings: "Bookings",
  impact: "Impact passport",
  safety: "Safety center",
  partner: "Partner workspace",
  command: "Operations overview",
  recovery: "Self-healing journeys",
  demo: "The connected journey",
  settings: "System & integrations",
};
const currentPage = () => {
  const p = window.location.pathname.slice(1) as Page;
  return authorizedPage(
    productionAuth?.getMember()?.role,
    pages.includes(p) ? p : "explore",
  ) as Page;
};
export default function App() {
  const member = productionAuth?.getMember(),
    can = (p: Page) => !member || authorizedPage(member.role, p) === p;
  const [page, setPage] = useState<Page>(currentPage),
    [mobile, setMobile] = useState(false),
    [request, setRequest] = useState(defaultPrompt),
    [selected, setSelected] = useState(""),
    [providerId, setProviderId] = useState(member?.provider_id ?? ""),
    [notice, setNotice] = useState(""),
    [notifications, setNotifications] = useState(false);
  const role: Role = member
    ? member.role === "superadmin"
      ? "ops"
      : (member.role as Role)
    : page === "partner"
      ? "provider"
      : ["command", "recovery", "demo", "settings"].includes(page)
        ? "ops"
        : "traveler";
  const api = useSafari(role, role === "provider" ? providerId : undefined),
    { state } = api;
  const journey =
    state.journeys.find((j) => j.id === selected) ?? state.journeys[0];
  function navigate(requested: Page) {
    const p = authorizedPage(member?.role, requested) as Page;
    setPage(p);
    setMobile(false);
    window.history.pushState({}, "", p === "explore" ? "/" : `/${p}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  useEffect(() => {
    const change = () => {
      const next = currentPage();
      const path = next === "explore" ? "/" : `/${next}`;
      if (window.location.pathname !== path)
        window.history.replaceState({}, "", path);
      setPage(next);
    };
    change();
    window.addEventListener("popstate", change);
    return () => window.removeEventListener("popstate", change);
  }, []);
  async function plan() {
    const result = await api.action(
      "/journeys",
      { request, idempotency_key: crypto.randomUUID() },
      "traveler",
    );
    if (result?.journey) {
      setSelected(result.journey.id);
      if (page !== "demo") navigate("journey");
      setNotice(
        "Your itinerary is ready. Review it before sending booking requests.",
      );
    }
  }
  const booking = () =>
    journey &&
    void api.action(
      `/journeys/${journey.id}/book`,
      { authorized: true },
      "traveler",
    );
  const providerApi =
    member?.role === "provider"
      ? {
          ...api,
          state: {
            ...state,
            providers: state.providers.filter(
              (p) => p.id === member.provider_id,
            ),
          },
        }
      : api;
  const mobileNav: [Page, string, typeof Compass][] =
    member?.role === "provider"
      ? [
          ["partner", "Partner", Users],
          ["settings", "Settings", Settings],
        ]
      : member && ["ops", "superadmin"].includes(member.role)
        ? [
            ["command", "Command", LayoutDashboard],
            ["recovery", "Recovery", RefreshCw],
            ["settings", "Settings", Settings],
          ]
        : nav.slice(0, 4);
  const common = {
    api,
    journey,
    request,
    setRequest,
    plan,
    booking,
    navigate,
    selected: journey?.id ?? "",
    setSelected,
  };
  return (
    <MotionConfig reducedMotion="user">
      <div className={`app-shell ${page === "demo" ? "demo-shell" : ""}`}>
        <aside className={`sidebar ${mobile ? "open" : ""}`}>
          <a
            href="/"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              navigate("explore");
            }}
          >
            <span className="brand-icon">
              <Compass size={25} />
            </span>
            <span>
              SAFARI<span className="brand-os">OS</span>
              <small>THE JOURNEY, CONNECTED.</small>
            </span>
          </a>
          <button
            aria-label="Close navigation"
            className="icon-button close-nav"
            onClick={() => setMobile(false)}
          >
            <X />
          </button>
          <div className="workspace">
            <span className="workspace-icon">
              <Compass size={19} />
            </span>
            <div>
              <strong>Your travel space</strong>
              <small>Every journey. Every phone.</small>
            </div>
            <ChevronDown size={14} />
          </div>
          {nav.some(([p]) => can(p)) && (
            <span className="nav-label">DISCOVER & GO</span>
          )}
          <nav aria-label="Main navigation">
            {nav
              .filter(([p]) => can(p))
              .map(([p, title, Icon]) => (
                <button
                  key={p}
                  onClick={() => navigate(p)}
                  className={page === p ? "active" : ""}
                >
                  <Icon size={19} />
                  {title}
                  {p === "concierge" && <span className="new-tag">AI</span>}
                </button>
              ))}
          </nav>
          <div className="nav-divider" />
          <span className="nav-label">THE CONNECTED ECOSYSTEM</span>
          <nav aria-label="Ecosystem navigation">
            {(
              [
                ["partner", "SAFARI Partner", Users],
                ["command", "SAFARI Command", LayoutDashboard],
                ["recovery", "Recovery center", RefreshCw],
                ["demo", "Experience the demo", Play],
              ] as [Page, string, typeof Compass][]
            )
              .filter(([p]) => can(p))
              .map(([p, title, Icon]) => (
                <button
                  key={p}
                  onClick={() => navigate(p)}
                  className={page === p ? "active" : ""}
                >
                  <Icon size={18} />
                  {title}
                  {p === "recovery" &&
                    state.recoveries.some(
                      (r) =>
                        !["RECOVERED", "RECOVERY_FAILED"].includes(r.status),
                    ) && <span className="nav-count">!</span>}
                </button>
              ))}
          </nav>
          <div className="sidebar-bottom">
            {can("safety") && (
              <button className="safety-nav" onClick={() => navigate("safety")}>
                <ShieldCheck size={20} />
                <div>
                  <strong>Travel with peace of mind</strong>
                  <small>Your safety center</small>
                </div>
              </button>
            )}
            <button className="profile" onClick={() => navigate("settings")}>
              <span className="avatar">
                {member?.display_name?.slice(0, 2).toUpperCase() ?? "AM"}
              </span>
              <div>
                <strong>{member?.display_name ?? "Your travel space"}</strong>
                <small>
                  {member
                    ? "Verified organization account"
                    : "Demonstration account"}
                </small>
              </div>
              <Settings size={17} />
            </button>
          </div>
        </aside>
        {mobile && (
          <div className="nav-scrim" onClick={() => setMobile(false)} />
        )}
        <div className="main-shell">
          <header className="topbar">
            <div className="breadcrumb">
              <button
                className="icon-button mobile-toggle"
                aria-label="Open navigation"
                onClick={() => setMobile(true)}
              >
                <Menu size={21} />
              </button>
              <span>
                {role === "ops"
                  ? "SAFARI Command"
                  : role === "provider"
                    ? "SAFARI Partner"
                    : "SAFARI Traveler"}
              </span>
              <span className="crumb-separator">/</span>
              <strong>{titles[page]}</strong>
            </div>
            <div className="topbar-right">
              <span className="demo-label">
                {authConfiguration.enabled
                  ? "VERIFIED ACCOUNT"
                  : "DEMO WORKSPACE"}
              </span>
              <button
                className="locale"
                onClick={() =>
                  setNotice(
                    "English interface · Kiswahili commands: NDIYO, KUBALI, HAPANA, FUTA.",
                  )
                }
              >
                <Globe2 size={15} />
                <span>EN</span>
              </button>
              <button
                className="icon-button notification-trigger"
                aria-label="Notifications"
                onClick={() => setNotifications(!notifications)}
              >
                <Bell size={19} />
                {state.events.length > 0 && <i />}
              </button>
              <span className="avatar small">
                {member?.display_name?.slice(0, 2).toUpperCase() ?? "AM"}
              </span>
            </div>
          </header>
          {notifications && (
            <div className="notification-panel card">
              <div className="section-title">
                <h3>Journey notifications</h3>
                <button
                  className="icon-button"
                  aria-label="Close notifications"
                  onClick={() => setNotifications(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <EventFeed events={state.events} compact />
            </div>
          )}
          {(!api.online || !api.connected) && !api.loading && (
            <div className="connection-banner">
              <WifiOff size={16} />
              {!api.online
                ? "You’re offline. Showing your last saved itinerary."
                : "Connection unavailable. Showing saved information."}{" "}
              {api.synced && <span>Last sync {time(api.synced)} EAT.</span>}
              <button onClick={() => void api.refresh()}>Retry sync</button>
            </div>
          )}
          <AnimatePresence>
            {api.error && (
              <motion.div
                className="error-banner"
                role="alert"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <AlertTriangle size={18} />
                <span>{api.error}</span>
                <button
                  aria-label="Dismiss error"
                  onClick={() => api.setError("")}
                >
                  <X size={16} />
                </button>
              </motion.div>
            )}
            {notice && (
              <motion.div
                className="toast"
                role="status"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <CircleCheck size={19} />
                <span>{notice}</span>
                <button
                  aria-label="Dismiss notification"
                  onClick={() => setNotice("")}
                >
                  <X size={16} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          <main className={`content content-${page}`}>
            {["explore", "concierge", "journey", "bookings"].includes(page) && (
              <Traveler page={page} {...common} />
            )}
            {["partner", "command", "recovery"].includes(page) && (
              <Operations
                page={page}
                api={providerApi}
                providerId={providerId}
                setProviderId={setProviderId}
                navigate={navigate}
              />
            )}
            {page === "demo" && <Demo {...common} />}
            {["impact", "safety", "settings"].includes(page) && (
              <Extras
                page={page}
                api={api}
                journey={member?.role === "provider" ? undefined : journey}
              />
            )}
            {api.loading && (
              <div className="loading-overlay">
                <LoaderCircle className="spin" size={22} />
                <span>Connecting your travel space…</span>
              </div>
            )}
          </main>
          <footer className="app-footer">
            <span>
              <Compass size={14} />
              SAFARI OS · Every journey. Every language. Every phone.
            </span>
            <span>
              {member
                ? "Verified account / Provider records"
                : "Fictional providers / Demonstration workspace"}{" "}
              <span className={api.connected ? "live-dot" : "offline-dot"} />
            </span>
          </footer>
        </div>
        <nav className="mobile-bottom" aria-label="Mobile navigation">
          {mobileNav.map(([p, title, Icon]) => (
            <button
              key={p}
              onClick={() => navigate(p)}
              className={page === p ? "active" : ""}
            >
              <Icon size={21} />
              <span>{title}</span>
            </button>
          ))}
        </nav>
      </div>
    </MotionConfig>
  );
}
