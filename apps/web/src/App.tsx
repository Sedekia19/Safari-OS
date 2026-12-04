import { useEffect, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  Compass,
  Search,
  Sparkles,
  Route,
  CalendarDays,
  Users,
  LayoutDashboard,
  RefreshCw,
  Play,
  ShieldCheck,
  Settings,
  Menu,
  X,
  Globe2,
  Bell,
  WifiOff,
  AlertTriangle,
  CircleCheck,
  LoaderCircle,
  Wallet,
  BedDouble,
  Map,
} from "lucide-react";
import type { Role } from "./types";
import { useSafari } from "./useSafari";
import {
  authorizedPage,
  accountAuth,
} from "./authSession";
import { defaultPrompt, time } from "./lib";
import { EventFeed } from "./components";
import Traveler from "./Traveler";
import Operations from "./Operations";
import Demo from "./Demo";
import Extras from "./Extras";
import { TravelHome, ExperienceHub, GuidedPlanner, PaymentCenter, DispatchBoard } from "./Hospitality";
import { useLabel, useLocale } from "./Locale";
import Stays, { StayManager, MyStayBookings } from "./Stays";
import Places from "./Places";
import { HospitalityDesk } from "./GuestServices";
import SafetyCenter, { SafetyDesk } from "./SafetyCenter";
import TripTracking from "./TripTracking";
export type Page =
  | "explore"
  | "experiences"
  | "concierge"
  | "journey"
  | "bookings"
  | "payments"
  | "stays"
  | "places"
  | "safety"
  | "partner"
  | "command"
  | "recovery"
  | "demo"
  | "settings";
const pages: Page[] = [
  "explore",
  "experiences",
  "concierge",
  "journey",
  "bookings",
  "payments",
  "stays",
  "places",
  "safety",
  "partner",
  "command",
  "recovery",
  "demo",
  "settings",
];
const nav: [Page, string, typeof Compass][] = [
  ["explore", "Home", Compass],
  ["experiences", "Experiences", Search],
  ["stays", "Hotels & rooms", BedDouble],
  ["places", "Places & local guides", Map],
  ["concierge", "Plan a trip", Sparkles],
  ["journey", "My journey", Route],
  ["bookings", "Bookings", CalendarDays],
  ["payments", "Payments & receipts", Wallet],
];
const titles: Record<Page, string> = {
  explore: "Home",
  experiences: "Experiences",
  concierge: "Plan a trip",
  journey: "My journey",
  bookings: "Bookings",
  payments: "Payments & receipts",
  stays: "Hotels & rooms",
  places: "Places & local guides",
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
    accountAuth?.getMember()?.role,
    pages.includes(p) ? p : "explore",
  ) as Page;
};
export default function App() {
  const { language, toggle, t } = useLocale();
  const translate = useLabel();
  const member = accountAuth?.getMember(),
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
          {nav.some(([p]) => can(p)) && (
            <span className="nav-label">{translate("DISCOVER & GO")}</span>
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
                  {translate(title)}
                  {p === "concierge" && <span className="new-tag">{t("PLAN", "PANGA")}</span>}
                </button>
              ))}
          </nav>
          <div className="nav-divider" />
          <span className="nav-label">{translate("THE CONNECTED ECOSYSTEM")}</span>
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
                  {translate(title)}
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
                  <strong>{translate("Travel with peace of mind")}</strong>
                  <small>{translate("Your safety center")}</small>
                </div>
              </button>
            )}
            <button className="profile" onClick={() => navigate("settings")}>
              <span className="avatar">
                {member?.display_name?.slice(0, 2).toUpperCase() ?? "AM"}
              </span>
              <div>
                <strong>{member?.display_name ?? "Traveler account"}</strong>
                <small>
                  {member
                    ? "Signed-in account"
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
              <strong>{translate(titles[page])}</strong>
            </div>
            <div className="topbar-right">
              <span className="demo-label">
                {state.is_demo ? "DEMO DATA" : "SIGNED IN"}
              </span>
              <button
                className="locale"
                onClick={toggle}
                aria-label={t("Switch to Kiswahili", "Switch to English")}
              >
                <Globe2 size={15} />
                <span>{language === "en" ? "EN / SW" : "SW / EN"}</span>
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
            {page === "explore" && <TravelHome navigate={navigate} />}
            {page === "experiences" && <ExperienceHub api={api} navigate={navigate} setSelected={setSelected} />}
            {page === "concierge" && <GuidedPlanner api={api} navigate={navigate} setSelected={setSelected} />}
            {page === "payments" && <PaymentCenter api={api} />}
            {page === "stays" && <Stays />}
            {page === "places" && <Places />}
            {["bookings", "payments"].includes(page) && <MyStayBookings />}
            {page === "safety" && <SafetyCenter />}
            {page === "journey" && <TripTracking />}
            {["journey", "bookings"].includes(page) && (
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
            {page === "command" && <><DispatchBoard api={api} /><PaymentCenter api={api} operations /></>}
            {["command", "partner"].includes(page) && <><StayManager /><HospitalityDesk /></>}
            {page === "command" && <SafetyDesk />}
            {page === "demo" && <Demo {...common} />}
            {page === "settings" && (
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
                ? state.is_demo ? "Signed-in account / Fictional providers" : "Signed-in account / Provider records"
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
              <span>{translate(title)}</span>
            </button>
          ))}
        </nav>
      </div>
    </MotionConfig>
  );
}
