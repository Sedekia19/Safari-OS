import {
  MapPin,
  Compass,
  ArrowUpRight,
  RefreshCw,
  Check,
  Play,
  Smartphone,
  Leaf,
  ShieldCheck,
  Sunset,
  Utensils,
  Mountain,
  Sparkles,
  Send,
  Download,
  Search,
  CalendarDays,
  Clock3,
} from "lucide-react";
import type { Journey } from "./types";
import type { Safari } from "./useSafari";
import type { Page } from "./App";
import {
  Badge,
  Button,
  Empty,
  PageIntro,
  RequestBox,
  Timeline,
  BudgetCard,
  JourneySwitcher,
  RecoveryCard,
} from "./components";
import JourneyMap from "./JourneyMap";
import { money, time, defaultPrompt, destinationImages } from "./lib";
import { useLocale } from "./Locale";
export interface TravelerProps {
  api: Safari;
  journey?: Journey;
  request: string;
  setRequest: (s: string) => void;
  plan: () => Promise<void>;
  booking: () => void;
  navigate: (p: Page) => void;
  selected: string;
  setSelected: (s: string) => void;
}
export default function Traveler({
  page,
  api,
  journey: j,
  request,
  setRequest,
  plan,
  booking,
  navigate,
  setSelected,
}: TravelerProps & { page: Page }) {
  const { t } = useLocale();
  const { state } = api,
    rs = state.recoveries.filter((r) => r.journey_id === j?.id),
    active = rs.find(
      (r) => !["RECOVERED", "RECOVERY_FAILED"].includes(r.status),
    );
  const prompts = [
    defaultPrompt,
    "I have $100 and six hours in Dar es Salaam. I want culture, food, and a sunset experience.",
    "I have $100 and six hours in Arusha. I want culture, food, and sunset.",
  ];
  if (page === "explore")
    return (
      <>
        <div className="page-intro">
          <div>
            <span className="eyebrow">LESS PLANNING. MORE POSSIBILITY.</span>
            <h1>Where will curiosity take you?</h1>
            <p>
              Local connections. Extraordinary places. A journey that keeps
              working.
            </p>
          </div>
          <span className="location-pill">
            <MapPin size={15} />
            Made for Africa
          </span>
        </div>
        <section
          className="hero"
          style={{
            backgroundImage: `linear-gradient(90deg,rgba(6,46,42,.8),rgba(7,53,45,.03)),url('${destinationImages.Zanzibar}')`,
          }}
        >
          <div className="hero-content">
            <span className="hero-location">
              <MapPin size={13} />
              ZANZIBAR, TANZANIA
            </span>
            <h2>
              Africa awaits.
              <br />
              Let SAFARI handle
              <br />
              the journey.
            </h2>
            <p>
              A little more discovery.
              <br />A lot less “what happens next?”
            </p>
            <div className="hero-signature">
              <Compass size={18} />
              EVERY JOURNEY. EVERY LANGUAGE. EVERY PHONE.
            </div>
          </div>
          <div className="hero-note">
            <span className="live-dot" />
            <span>Discover the Swahili coast</span>
            <small>Your next chapter starts here</small>
          </div>
        </section>
        <div className="hero-request">
          <RequestBox
            request={request}
            setRequest={setRequest}
            onPlan={() => void plan()}
            busy={api.busy}
          />
          <div className="prompt-chips">
            <span>A LITTLE INSPIRATION</span>
            {[
              "Six hours in Zanzibar",
              "A taste of Dar es Salaam",
              "Culture and coffee in Arusha",
            ].map((p, i) => (
              <button
                key={p}
                onClick={() => {
                  setRequest(prompts[i]);
                  navigate("concierge");
                }}
              >
                {
                  [
                    <Sunset key="s" size={13} />,
                    <Utensils key="u" size={13} />,
                    <Mountain key="m" size={13} />,
                  ][i]
                }
                {p}
              </button>
            ))}
          </div>
        </div>
        <div className="explore-lower">
          <div>
            <div className="section-title">
              <div>
                <span className="eyebrow">YOUR NEXT GREAT STORY</span>
                <h2>
                  {j
                    ? "Your journey is taking shape"
                    : "Closer to the places. Closer to the people."}
                </h2>
              </div>
              {j && (
                <button
                  className="text-button"
                  onClick={() => navigate("journey")}
                >
                  View journey <ArrowUpRight size={15} />
                </button>
              )}
            </div>
            {j ? (
              <section className="card active-journey">
                <div className="journey-card-top">
                  <span
                    className="journey-thumbnail"
                    style={{
                      backgroundImage: `url('${destinationImages.Zanzibar}')`,
                    }}
                  />
                  <div>
                    <Badge status={j.status} />
                    <h3>{j.title}</h3>
                    <p>
                      <MapPin size={13} />
                      {j.destination} · {j.activities.length} experiences ·{" "}
                      {j.date}
                    </p>
                  </div>
                  <Compass className="journey-decoration" size={51} />
                </div>
                <Timeline journey={j} compact recoveries={rs} />
              </section>
            ) : (
              <div className="discovery-cards">
                {(["Zanzibar", "Arusha"] as const).map((dest, i) => (
                  <button
                    className="destination-card"
                    key={dest}
                    onClick={() => {
                      setRequest(
                        `I have $100 and six hours in ${dest}. I want culture, food, and sunset.`,
                      );
                      navigate("concierge");
                    }}
                  >
                    <img
                      src={destinationImages[dest]}
                      alt={
                        i
                          ? "Wild landscapes of Tanzania"
                          : "The Indian Ocean coastline"
                      }
                      loading="lazy"
                    />
                    <span className="destination-overlay">
                      <small>
                        {i
                          ? "A DIFFERENT PERSPECTIVE"
                          : "ISLAND TIME, REIMAGINED"}
                      </small>
                      <strong>{dest}</strong>
                      <span>Find your own kind of extraordinary</span>
                    </span>
                    <span className="destination-icon">
                      <ArrowUpRight size={20} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <aside className="healing-story">
            <div className="story-icon">
              <RefreshCw size={22} />
            </div>
            <span className="eyebrow">MEET SELF-HEALING TOURISM</span>
            <h3>
              Plans change.
              <br />
              Your day doesn’t
              <br />
              have to fall apart.
            </h3>
            <p>
              A guide cancels? We check your budget, timing, and the rest of
              your day to find a replacement. You decide what happens next.
            </p>
            <button className="text-button" onClick={() => navigate("demo")}>
              See a journey recover <Play size={14} />
            </button>
            <div className="story-line">
              <span>
                <Check size={12} />
              </span>
              <i />
              <span>
                <RefreshCw size={12} />
              </span>
              <i />
              <span>
                <Check size={12} />
              </span>
            </div>
          </aside>
        </div>
        <div className="value-strip">
          <span>
            <Smartphone size={19} />
            Smart journeys. Basic phones.
          </span>
          <span>
            <Leaf size={19} />
            Local people at the heart.
          </span>
          <span>
            <ShieldCheck size={19} />
            Your approval. Always.
          </span>
        </div>
      </>
    );
  if (page === "concierge")
    return (
      <>
        <PageIntro
          eyebrow="A LITTLE LOCAL INTELLIGENCE"
          title="Tell us what a great day looks like."
          detail="Your time, your budget, your kind of adventure. We’ll connect the pieces."
        />
        <div className="concierge-layout">
          <div>
            <RequestBox
              request={request}
              setRequest={setRequest}
              onPlan={() => void plan()}
              busy={api.busy}
            />
            <div className="concierge-prompts">
              {prompts.map((p) => (
                <button key={p} onClick={() => setRequest(p)}>
                  <Compass size={17} />
                  {p}
                </button>
              ))}
            </div>
            <section className="card transparency">
              <ShieldCheck size={22} />
              <div>
                <h3>Real constraints. Transparent recommendations.</h3>
                <p>
                  Every experience comes from the provider database.
                  Availability, capacity, time, and cost are checked in code.
                  Without an LLM key, a deterministic natural-language parser
                  extracts supported preferences. No model capability is
                  implied.
                </p>
              </div>
            </section>
            {j && (
              <div className="card">
                <div className="section-title">
                  <h3>Your most recent itinerary</h3>
                  <button
                    className="text-button"
                    onClick={() => navigate("journey")}
                  >
                    Open journey <ArrowUpRight size={15} />
                  </button>
                </div>
                <Timeline journey={j} compact />
              </div>
            )}
          </div>
          <aside>
            <JourneyMap journey={j} providers={state.providers} />
            <div className="card concierge-note">
              <span className="eyebrow">GOOD TO KNOW</span>
              <h3>Built around local connections.</h3>
              <p>
                All businesses in this workspace are fictional demonstration
                providers. Bookings need provider acceptance.
              </p>
              <span className="badge neutral">
                {state.providers.length} database-backed demo providers
              </span>
            </div>
          </aside>
        </div>
      </>
    );
  if (page === "journey")
    return (
      <>
        <PageIntro
          eyebrow="EVERY PIECE, CONNECTED"
          title={j?.title ?? "Your next chapter is unwritten."}
          detail={
            j
              ? `${j.destination}, Tanzania · ${j.date} · All times East Africa Time`
              : "Start with an idea. We’ll help turn it into a connected journey."
          }
          actions={
            j && (
              <Button
                secondary
                onClick={() => {
                  const blob = new Blob([JSON.stringify(j, null, 2)], {
                      type: "application/json",
                    }),
                    a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = "safari-itinerary.json";
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                <Download size={16} />
                Save itinerary
              </Button>
            )
          }
        />
        {j ? (
          <>
            <JourneySwitcher
              journeys={state.journeys}
              id={j.id}
              change={setSelected}
            />
            <div className="hub-actions journey-next-actions"><Button secondary onClick={() => navigate("payments")}>{t("Payments & receipts", "Malipo na risiti")}</Button><Button secondary onClick={() => navigate("explore")}>{t("Find another experience", "Tafuta huduma nyingine")}</Button></div>
            {active && <RecoveryCard recovery={active} journey={j} api={api} />}
            <div className="journey-layout">
              <section className="card">
                <div className="section-title">
                  <div>
                    <span className="eyebrow">YOUR JOURNEY DIGITAL TWIN</span>
                    <h2>A day worth getting lost in.</h2>
                  </div>
                  <Badge status={j.status} />
                </div>
                <Timeline journey={j} recoveries={rs} />
                {j.activities.some((a) => a.status === "DRAFT") && (
                  <div className="booking-approval">
                    <div>
                      <ShieldCheck size={22} />
                      <p>
                        <strong>Happy with the plan?</strong>
                        <br />
                        Each provider confirms separately. In local mode, no
                        network SMS is sent. Configured sends may incur charges.
                      </p>
                    </div>
                    <Button
                      testid="book-journey"
                      onClick={booking}
                      disabled={api.busy || !api.online}
                    >
                      <Send size={15} />
                      Approve & request bookings
                    </Button>
                  </div>
                )}
              </section>
              <aside>
                <JourneyMap journey={j} providers={state.providers} />
                <BudgetCard journey={j} />
                <div className="card sync-card">
                  <span
                    className={api.connected ? "live-dot" : "offline-dot"}
                  />
                  <div>
                    <strong>
                      {api.connected
                        ? "Your journey is synchronized"
                        : "Saved itinerary"}
                    </strong>
                    <p>
                      {api.synced
                        ? `Updated ${time(api.synced)} EAT`
                        : "Waiting for first sync"}{" "}
                      · 2-second updates
                    </p>
                  </div>
                </div>
              </aside>
            </div>
          </>
        ) : (
          <Empty
            title="Your journey starts with a thought"
            detail="Describe where you want to go, what you love, and what you want to spend."
            action={
              <Button onClick={() => navigate("concierge")}>
                <Sparkles size={15} />
                Plan a journey
              </Button>
            }
          />
        )}
      </>
    );
  return (
    <>
      <PageIntro
        eyebrow="THE DETAILS, TAKEN CARE OF"
        title="Your bookings"
        detail="Every request, confirmation, and change. In one place."
      />
      {state.bookings.length ? (
        <>
          <div className="stat-grid">
            {["PENDING_PROVIDER", "CONFIRMED", "CANCELED"].map((s) => (
              <div className="stat-card" key={s}>
                <CalendarDays size={19} />
                <strong>
                  {state.bookings.filter((b) => b.status === s).length}
                </strong>
                <span>{s.toLowerCase().replaceAll("_", " ")}</span>
              </div>
            ))}
          </div>
          <div className="card table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Experience / reference</th>
                  <th>When</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {state.bookings.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <strong>
                        {state.providers.find((p) => p.id === b.provider_id)
                          ?.name ?? "Provider"}
                      </strong>
                      <small>{b.reference}</small>
                    </td>
                    <td>
                      <span className="inline">
                        <Clock3 size={13} />
                        {time(b.start_time)} EAT
                      </span>
                      <small>{b.start_time.slice(0, 10)}</small>
                    </td>
                    <td>{money(b.cost_minor, b.currency)}</td>
                    <td>
                      <Badge status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fine">
            <ShieldCheck size={13} />A confirmation records provider acceptance.
            It is not a payment receipt.
          </p>
        </>
      ) : (
        <Empty
          title="Good things are on the horizon"
          detail="Your booking requests will appear here after you review an itinerary."
          action={
            <Button onClick={() => navigate("concierge")}>
              <Search size={15} />
              Find your next experience
            </Button>
          }
        />
      )}
    </>
  );
}
