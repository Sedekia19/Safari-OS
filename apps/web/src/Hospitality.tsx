import { useEffect, useRef, useState } from "react";
import { CalendarDays, Compass, Leaf, MapPin, MessageSquare, RefreshCw, Search, ShieldCheck, Smartphone, Users, Wallet } from "lucide-react";
import type { Page } from "./App";
import type { Safari } from "./useSafari";
import { tokenFor } from "./useSafari";
import { Badge, Button, Empty } from "./components";
import { destinationImages, money, time } from "./lib";
import { useLocale } from "./Locale";
import { DestinationGallery } from "./Places";
import {providerPhoto,ListingPhotoCredit} from "./listingPhotos";

const destinations = ["Zanzibar", "Dar es Salaam", "Arusha", "Moshi"];
const tomorrow = () => {
  const d = new Date(Date.now() + 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
};
const minute = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
type Nav = (page: Page) => void;

export function TravelHome({navigate}:{navigate:Nav}) {
  const {t}=useLocale();
  return <div className="hospitality-page">
    <section className="connected-hero" style={{ backgroundImage: `linear-gradient(90deg,rgba(9,38,30,.96),rgba(9,38,30,.65)),url('${destinationImages.Zanzibar}')` }}>
      <span className="eyebrow">{t("LOCAL PEOPLE. CONNECTED JOURNEYS.", "WENYEJI. SAFARI ZILIZOUNGANISHWA.")}</span>
      <h1>{t("Your journey keeps moving.", "Safari yako inaendelea.")}</h1>
      <p>{t("Book local experiences. Connect through basic phones. Find a way forward when plans change.", "Hifadhi huduma za wenyeji. Wasiliana kwa simu za kawaida. Pata suluhisho mipango inapobadilika.")}</p>
      <div className="hub-actions">
        <Button onClick={() => navigate("concierge")}><Compass size={18} />{t("Plan my trip", "Panga safari yangu")}</Button>
        <Button secondary onClick={() => navigate("experiences")}><Search size={18} />{t("Browse experiences", "Gundua huduma")}</Button>
        <Button secondary onClick={() => navigate("journey")}><RefreshCw size={18} />{t("View my journey", "Ona safari yangu")}</Button>
      </div>
      <div className="hero-proof"><span><Smartphone size={17} />{t("SMS provider participation", "Watoa huduma kupitia SMS")}</span><span><ShieldCheck size={17} />{t("You approve every replacement", "Unaidhinisha kila mbadala")}</span></div>
    </section>
    <div className="mode-strip"><MessageSquare size={18} /><span>{t("Demo workspace · Fictional providers · SMS is simulated locally · Payments are demonstration records", "Eneo la majaribio · Watoa huduma wa mfano · SMS za ndani za majaribio · Malipo ni kumbukumbu za mfano")}</span></div>
    <DestinationGallery navigate={navigate} />
    <div className="hub-story"><RefreshCw size={26} /><div><h2>{t("One cancellation should not cancel your day.", "Kughairiwa mara moja kusiharibu siku yako.")}</h2><p>{t("SAFARI OS checks replacement options against your budget and schedule. You choose; the new provider confirms.", "SAFARI OS hukagua mbadala kulingana na bajeti na ratiba. Unachagua; mtoa huduma mpya anathibitisha.")}</p></div><Button secondary onClick={() => navigate("journey")}>{t("View my itinerary", "Ona ratiba yangu")}</Button></div>
  </div>;
}

export function ExperienceHub({ api, navigate, setSelected }: { api: Safari; navigate: Nav; setSelected: (id: string) => void }) {
  const { t, language } = useLocale();
  const [destination, setDestination] = useState(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("destination") ?? "Zanzibar"), [search, setSearch] = useState(""),
    [category, setCategory] = useState("all"), [currency, setCurrency] = useState("TZS"),
    [date, setDate] = useState(tomorrow), [start, setStart] = useState("12:00"),
    [group, setGroup] = useState(1), [accessible, setAccessible] = useState(false),
    [dietary, setDietary] = useState(""), [selectedService, selectService] = useState(""),
    [authorized, setAuthorized] = useState(false), [key, setKey] = useState(() => crypto.randomUUID());
  const options = api.state.providers.flatMap(p => (p.services ?? []).map(s => ({ p, s })))
    .filter(({ p, s }) => !["hotel", "homestay"].includes(p.category) && p.destination === destination
      && (category === "all" || p.category === category) && (!accessible || p.accessible)
      && (!dietary || p.category !== "food" || p.dietary?.includes(dietary))
      && p.languages.includes(language) && p.capacity >= group
      && `${p.name} ${s.title}`.toLowerCase().includes(search.toLowerCase()));
  const [linkedProvider,setLinkedProvider] = useState(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("provider") ?? "");
  const visibleOptions = linkedProvider ? options.filter(o => o.p.id === linkedProvider) : options;
  const chosen = options.find(o => o.s.id === selectedService);
  const review = useRef<HTMLElement>(null);
  useEffect(() => { if (selectedService) review.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [selectedService]);
  const categories: [string, string, string][] = [["all", "All experiences", "Huduma zote"], ["culture", "Culture", "Utamaduni"], ["food", "Local food", "Chakula cha asili"], ["sunset", "Sunset", "Machweo"], ["artisan", "Artisans", "Mafundi"], ["spice", "Spice gardens", "Bustani za viungo"], ["transport", "Transfers", "Usafiri"]];
  async function reserve() {
    if (!chosen) return;
    const response = await api.action("/reservations", { service_id: chosen.s.id, date, start_minute: minute(start), group_size: group, currency, language, accessible, dietary: dietary ? [dietary] : [], authorized, idempotency_key: key }, "traveler");
    if (response?.journey) { setSelected(response.journey.id); selectService(""); setAuthorized(false); setKey(crypto.randomUUID()); navigate("journey"); }
  }
  return <div className="hospitality-page">
    <div className="page-intro"><div><span className="eyebrow">{t("DISCOVER LOCAL EXPERIENCES", "GUNDUA HUDUMA ZA WENYEJI")}</span><h1>{t("Find your next local experience.", "Tafuta huduma yako ijayo.")}</h1><p>{t("Compare food, culture, crafts and guided activities, then review your booking here.", "Linganisha chakula, utamaduni, ufundi na shughuli za waongoza safari, kisha kagua uhifadhi wako hapa.")}</p></div></div>
    <section className="card service-discovery">
      <div className="section-title"><div><span className="eyebrow">{t("DISCOVER & RESERVE", "GUNDUA NA HIFADHI")}</span><h2>{t("A local connection starts here.", "Uhusiano na wenyeji unaanzia hapa.")}</h2></div><span className="inline"><MapPin size={17} />{destination}</span></div>
      {linkedProvider&&<div className="mode-strip"><span>{t("Showing experiences from the guide you selected.","Unaona huduma za mwongozo uliouchagua.")}</span><Button secondary onClick={()=>{setLinkedProvider("");selectService("");}}>{t("Show all providers","Ona watoa huduma wote")}</Button></div>}
      <div className="booking-filters">
        <label>{t("Destination", "Mahali")}<select value={destination} onChange={e => { setDestination(e.target.value); setLinkedProvider(""); selectService(""); }}>{destinations.map(d => <option key={d}>{d}</option>)}</select></label>
        <label>{t("Search experiences", "Tafuta huduma")}<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("Guide, food, crafts…", "Mwongoza safari, chakula…")} /></label>
        <label>{t("Travel date", "Tarehe ya safari")}<input required type="date" value={date} min={new Date().toLocaleDateString("en-CA")} onChange={e => setDate(e.target.value)} /></label>
        <label>{t("Start time (EAT)", "Saa ya kuanza (EAT)")}<input required type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
        <label>{t("Guests", "Wageni")}<input type="number" min="1" max="50" value={group} onChange={e => setGroup(Math.max(1, Number(e.target.value)))} /></label>
        <label>{t("Currency", "Sarafu")}<select value={currency} onChange={e => setCurrency(e.target.value)}><option>TZS</option><option>USD</option></select></label>
        <label>{t("Dietary needs", "Mahitaji ya chakula")}<select value={dietary} onChange={e => setDietary(e.target.value)}><option value="">{t("No preference", "Hakuna upendeleo")}</option><option value="vegetarian">{t("Vegetarian", "Mboga tu")}</option><option value="halal">Halal</option></select></label>
        <label className="check-field"><input type="checkbox" checked={accessible} onChange={e => setAccessible(e.target.checked)} />{t("Step-free access required", "Nahitaji njia bila ngazi")}</label>
      </div>
      <div className="category-pills" aria-label={t("Experience category", "Aina ya huduma")}>{categories.map(([value, en, sw]) => <button aria-pressed={category === value} className={category === value ? "active" : ""} key={value} onClick={() => setCategory(value)}>{t(en, sw)}</button>)}</div>
      <p className="fine">{t("Quotes are per guest. Booking checks the selected time and database capacity. Photos illustrate each experience; your provider confirms the menu or activity. Choose Rooms for overnight stays.", "Bei ni kwa kila mgeni. Saa na nafasi hukaguliwa unapotuma ombi. Picha ni mifano; mtoa huduma huthibitisha chakula au shughuli. Chagua Vyumba kwa malazi.")}</p>
      <div className="service-grid">{visibleOptions.map(({ p, s }) => <article className={`experience-card ${selectedService === s.id ? "chosen" : ""}`} key={s.id}>
        <div className="experience-photo"><img src={providerPhoto(p).src} alt={providerPhoto(p).alt} loading="lazy" width="700" height="440"/><span>{p.category === "food" ? t("Food inspiration", "Mfano wa chakula") : t("Experience inspiration", "Mfano wa huduma")}</span></div><ListingPhotoCredit photo={providerPhoto(p)}/>
        <div className="service-tags">{p.community_owned && <span><Leaf size={13} />{t("Community owned", "Inamilikiwa na jamii")}</span>}<span>{p.available ? t("Taking requests", "Inapokea maombi") : t("Unavailable", "Haipatikani")}</span></div>
        <h3>{s.title}</h3><p>{p.name}</p><div className="service-details"><span><CalendarDays size={15} />{s.duration_minutes} {t("minutes", "dakika")}</span><span><Users size={15} />{t("Up to", "Hadi")} {p.capacity}</span><span>EN / SW</span>{p.accessible && <span>{t("Step-free", "Bila ngazi")}</span>}</div>
        <div className="service-price"><strong>{money(s.prices[currency] * group, currency)}</strong><small>{group} {t("guest(s) · total", "wageni · jumla")}</small></div>
        <Button disabled={!p.available || api.busy || !api.online || s.prices[currency] == null} onClick={() => { selectService(s.id); setAuthorized(false); setKey(crypto.randomUUID()); }}>{selectedService === s.id ? t("Selected below", "Imechaguliwa hapa chini") : t("Review booking", "Kagua ombi")}</Button>
      </article>)}</div>
      {!visibleOptions.length && <Empty title={t("No matching experiences", "Hakuna huduma zinazolingana")} detail={t("Adjust the destination, group size, category, or accessibility filters.", "Badili mahali, idadi ya wageni, aina ya huduma au kichujio cha ufikivu.")} />}
    </section>
    {chosen && <section ref={review} className="card reservation-review" aria-live="polite"><div><span className="eyebrow">{t("REVIEW YOUR REQUEST", "KAGUA OMBI LAKO")}</span><h2>{chosen.s.title}</h2><p>{date} · {start} EAT · {group} {t("guest(s)", "wageni")} · {money(chosen.s.prices[currency] * group, currency)}</p><p>{t("This sends a request. Your reservation is confirmed only when the provider accepts. No payment is taken.", "Hili ni ombi. Nafasi inathibitishwa mtoa huduma akikubali. Hakuna malipo yanayochukuliwa.")}</p></div>
      <label className="check-field"><input type="checkbox" checked={authorized} onChange={e => setAuthorized(e.target.checked)} />{t("I authorize this booking request and provider messages.", "Naidhinisha ombi hili na ujumbe kwa mtoa huduma.")}</label><Button disabled={!authorized || api.busy || !api.online || !date || !start} onClick={() => void reserve()}>{api.busy ? t("Requesting…", "Inatuma…") : t("Send booking request", "Tuma ombi")}</Button></section>}

  </div>;
}

export function GuidedPlanner({ api, navigate, setSelected }: { api: Safari; navigate: Nav; setSelected: (id: string) => void }) {
  const { t, language } = useLocale();
  const [destination, setDestination] = useState("Zanzibar"), [date, setDate] = useState(tomorrow),
    [currency, setCurrency] = useState("USD"), [budget, setBudget] = useState(100), [guests, setGuests] = useState(1),
    [hours, setHours] = useState(6), [start, setStart] = useState("12:00"), [accessible, setAccessible] = useState(false),
    [dietary, setDietary] = useState(""), [interests, setInterests] = useState(["culture", "food", "sunset"]),
    [natural, setNatural] = useState(false), [request, setRequest] = useState("I have $100 and six hours in Zanzibar. I want culture, food, and sunset.");
  async function plan() {
    const response = await api.action("/journeys", { request: natural ? request : `Plan a ${hours}-hour trip in ${destination} for ${guests} guests.`, idempotency_key: crypto.randomUUID(), ...(!natural ? { preferences: { destination, date, currency, budget_minor: Math.round(budget * 100), group_size: guests, duration_minutes: Math.round(hours * 60), start_minute: minute(start), accessible, dietary: dietary ? [dietary] : [], interests, language, extraction_mode: "guided-form" } } : {}) }, "traveler");
    if (response?.journey) { setSelected(response.journey.id); navigate("journey"); }
  }
  return <div className="hospitality-page"><div className="page-intro"><div><span className="eyebrow">{t("YOUR TIME. YOUR BUDGET. YOUR CHOICE.", "MUDA WAKO. BAJETI YAKO. UCHAGUZI WAKO.")}</span><h1>{t("Build a day around you.", "Panga siku inayokufaa.")}</h1><p>{t("We match local providers and check the whole itinerary before you book.", "Tunatafuta watoa huduma na kukagua ratiba nzima kabla ya kuhifadhi.")}</p></div></div>
    <section className="card guided-planner"><div className="category-pills"><button aria-pressed={!natural} className={!natural ? "active" : ""} onClick={() => setNatural(false)}>{t("Guided planning", "Panga kwa hatua")}</button><button aria-pressed={natural} className={natural ? "active" : ""} onClick={() => setNatural(true)}>{t("Describe your trip", "Eleza safari yako")}</button></div>
    <form onSubmit={e => { e.preventDefault(); void plan(); }}>
      {natural ? <label>{t("What would make a great day?", "Siku nzuri kwako ni ipi?")}<textarea rows={5} required minLength={5} maxLength={2000} value={request} onChange={e => setRequest(e.target.value)} /><small>{t("Without model credentials, the rules planner supports English requests and English/Kiswahili provider preferences.", "Bila huduma ya AI, mpangaji wa kanuni anasoma maombi ya Kiingereza na mapendeleo ya watoa huduma wa Kiingereza/Kiswahili.")}</small></label> : <>
        <div className="booking-filters"><label>{t("Destination", "Mahali")}<select value={destination} onChange={e => setDestination(e.target.value)}>{destinations.map(d => <option key={d}>{d}</option>)}</select></label><label>{t("Date", "Tarehe")}<input required type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label>{t("Start time (EAT)", "Saa ya kuanza (EAT)")}<input required type="time" value={start} onChange={e => setStart(e.target.value)} /></label><label>{t("Hours available", "Saa ulizonazo")}<input required type="number" min="1" max="12" step="0.5" value={hours} onChange={e => setHours(Number(e.target.value))} /></label><label>{t("Total budget", "Bajeti yote")}<input required type="number" min="1" step="0.01" value={budget} onChange={e => setBudget(Number(e.target.value))} /></label><label>{t("Currency", "Sarafu")}<select value={currency} onChange={e => { setCurrency(e.target.value); setBudget(e.target.value === "TZS" ? 250000 : 100); }}><option>USD</option><option>TZS</option></select></label><label>{t("Guests", "Wageni")}<input required type="number" min="1" max="50" value={guests} onChange={e => setGuests(Number(e.target.value))} /></label><label>{t("Dietary needs", "Mahitaji ya chakula")}<select value={dietary} onChange={e => setDietary(e.target.value)}><option value="">{t("No preference", "Hakuna upendeleo")}</option><option value="vegetarian">{t("Vegetarian", "Mboga tu")}</option><option value="halal">Halal</option></select></label></div>
        <fieldset className="interest-options"><legend>{t("What would you like to do?", "Ungependa kufanya nini?")}</legend>{[["culture", "Culture", "Utamaduni"], ["food", "Local food", "Chakula cha asili"], ["sunset", "Sunset", "Machweo"], ["artisan", "Artisans", "Mafundi"], ["spice", "Spice gardens", "Viungo"]].map(([value, en, sw]) => <label className="check-field" key={value}><input type="checkbox" checked={interests.includes(value)} onChange={e => setInterests(list => e.target.checked ? [...list, value] : list.filter(v => v !== value))} />{t(en, sw)}</label>)}</fieldset>
        <label className="check-field"><input type="checkbox" checked={accessible} onChange={e => setAccessible(e.target.checked)} />{t("Require step-free access for every activity", "Nahitaji njia bila ngazi katika kila shughuli")}</label>
        <p className="fine">{t("Your selections are binding. If no complete trip fits, we explain the problem. Boat and garden activities may not have accessible alternatives in this demo dataset.", "Chaguo zako zitazingatiwa. Safari isipopatikana, tutaeleza tatizo. Baadhi ya shughuli za boti na bustani hazina mbadala bila ngazi katika data hii ya mfano.")}</p>
      </>}
      <button className="button" disabled={api.busy || !api.online || (!natural && !interests.length)}><Search size={17} />{api.busy ? t("Checking options…", "Inakagua chaguo…") : t("Find my itinerary", "Tafuta ratiba yangu")}</button>
    </form></section><div className="mode-strip"><ShieldCheck size={20} />{t("Database availability, group capacity, language, accessibility, travel time and total cost are checked. Booking requires your separate approval.", "Nafasi, idadi ya wageni, lugha, ufikivu, muda na gharama hukaguliwa. Kuhifadhi kunahitaji idhini yako tofauti.")}</div></div>;
}

export function PaymentCenter({ api, operations = false }: { api: Safari; operations?: boolean }) {
  const { t } = useLocale();
  const { bookings, payments = [], refunds = [] } = api.state;
  const [consent, setConsent] = useState(false);
  const pending = refunds.filter(r => r.status === "PENDING");
  async function receipt(id: string) {
    try {
      const response = await fetch(`/api/payments/${id}/receipt`, { headers: { Authorization: `Bearer ${await tokenFor()}` } });
      if (!response.ok) throw new Error(t("Receipt could not be loaded", "Risiti haikupatikana"));
      const data = await response.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `${data.receipt.reference}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { api.setError(error instanceof Error ? error.message : "Receipt unavailable"); }
  }
  return <section className="hospitality-page payment-center">
    <div className="page-intro"><div><span className="eyebrow">{t("BOOKINGS & MONEY, CLEARLY CONNECTED", "NAFASI NA MALIPO, KWA UWAZI")}</span><h1>{operations ? t("Refund desk", "Meza ya marejesho") : t("Payments & receipts", "Malipo na risiti")}</h1><p>{t("Track deposits, balances and refunds against each booking.", "Fuatilia amana, salio na marejesho kwa kila nafasi.")}</p></div><Wallet size={28} /></div>
    <div className="mode-strip"><ShieldCheck size={20} /><span>{t("DEMONSTRATION LEDGER · No M-Pesa account is connected. These actions record fictional payments and refunds; no real money moves.", "DAFTARI LA MAJARIBIO · Hakuna akaunti ya M-Pesa iliyounganishwa. Hizi ni kumbukumbu za mfano; hakuna pesa halisi zinazohamishwa.")}</span></div>
    {!operations && <label className="check-field ledger-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />{t("I understand and authorize fictional demo payment records.", "Ninaelewa na kuidhinisha kumbukumbu za malipo ya mfano.")}</label>}
    {operations ? <div className="card">{!pending.length && <p>{t("No refunds awaiting confirmation.", "Hakuna marejesho yanayosubiri uthibitisho.")}</p>}{pending.map(r => { const p = payments.find(p => p.id === r.payment_id); return <div className="ledger-row" key={r.id}><div><strong>{p?.reference}</strong><p>{money(r.amount_minor, p?.currency)}</p><Badge status="PENDING" /></div><Button disabled={api.busy || !api.online} onClick={() => void api.action(`/refunds/${r.id}/confirm-demo`, { authorized: true }, "ops")}>{t("Confirm demo refund", "Thibitisha rejesho la mfano")}</Button></div>; })}</div> : <>
      {!bookings.length && <Empty title={t("Your booking ledger is ready", "Daftari lako liko tayari")} detail={t("Request an experience and wait for provider acceptance before recording a deposit.", "Omba huduma na usubiri mtoa huduma akubali kabla ya kuweka amana.")} />}
      {bookings.map(b => {
        const paid = payments.filter(p => p.booking_id === b.id && ["SUCCEEDED", "SUCCEEDED_DEMO"].includes(p.status));
        const gross = paid.reduce((sum, p) => sum + p.amount_minor, 0);
        const returned = paid.reduce((sum, p) => sum + refunds.filter(r => r.payment_id === p.id && r.status === "CONFIRMED").reduce((n, r) => n + r.amount_minor, 0), 0);
        const outstanding = Math.max(0, b.cost_minor - gross);
        const payable = ["CONFIRMED", "COMPLETED"].includes(b.status) && outstanding > 0;
        const pay = (amount: number) => api.action("/payments/demo", { booking_id: b.id, amount_minor: amount, authorized: true, idempotency_key: `ledger-${b.id}-${gross}-${amount}` }, "traveler");
        return <article className="card booking-ledger" key={b.id}><div className="section-title"><div><h2>{api.state.providers.find(p => p.id === b.provider_id)?.name}</h2><p>{b.reference} · {b.start_time.slice(0, 10)} · {time(b.start_time)} EAT</p></div><Badge status={b.status} /></div>
          <dl className="ledger-totals">{[[t("Booking total", "Jumla ya nafasi"), b.cost_minor], [t("Recorded paid", "Malipo yaliyorekodiwa"), gross], [t("Confirmed refunds", "Marejesho yaliyothibitishwa"), returned], [t("Unpaid balance", "Salio lisilolipwa"), outstanding]].map(([label, value]) => <div key={String(label)}><dt>{label}</dt><dd>{money(Number(value), b.currency)}</dd></div>)}</dl>
          {payable && <div className="hub-actions">{gross === 0 && <Button disabled={!consent || api.busy || !api.online} onClick={() => void pay(Math.max(1, Math.round(b.cost_minor * .3)))}>{t("Record 30% demo deposit", "Rekodi amana ya mfano ya 30%")}</Button>}<Button secondary disabled={!consent || api.busy || !api.online} onClick={() => void pay(outstanding)}>{t("Record remaining demo balance", "Rekodi salio la mfano")}</Button></div>}
          {!paid.length && !payable && <p className="fine">{t("Payment is available after the provider confirms.", "Malipo yanapatikana mtoa huduma akithibitisha.")}</p>}
          {paid.map(p => { const refund = refunds.find(r => r.payment_id === p.id); return <div className="ledger-row" key={p.id}><div><strong>{p.reference}</strong><p>{money(p.amount_minor, p.currency)} · {t("Demo receipt", "Risiti ya mfano")}</p>{refund && <p>{refund.status === "CONFIRMED" ? t("Refund confirmed (demo)", "Rejesho limethibitishwa (mfano)") : t("Refund pending operations review", "Rejesho linasubiri ukaguzi")}</p>}</div><div className="hub-actions"><Button secondary onClick={() => void receipt(p.id)}>{t("Download receipt", "Pakua risiti")}</Button>{b.status === "CANCELED" && !refund && <Button disabled={api.busy || !api.online} secondary onClick={() => void api.action(`/payments/${p.id}/refund`, { authorized: true }, "traveler")}>{t("Request demo refund", "Omba rejesho la mfano")}</Button>}</div></div>; })}
        </article>;
      })}
    </>}
  </section>;
}

export function DispatchBoard({ api }: { api: Safari }) {
  const { t } = useLocale();
  const [date, setDate] = useState(tomorrow);
  const bookings = api.state.bookings.filter(b => b.start_time.slice(0, 10) === date && ["PENDING_PROVIDER", "CONFIRMED"].includes(b.status)).sort((a, b) => a.start_time.localeCompare(b.start_time));
  return <section className="card dispatch-board"><div className="section-title"><div><span className="eyebrow">{t("DAILY COORDINATION", "URATIBU WA SIKU")}</span><h2>{t("Provider dispatch board", "Ratiba ya watoa huduma")}</h2></div><label>{t("Date", "Tarehe")}<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label></div><p className="fine">{t("Confirmed providers receive one automatic reminder in the 24 hours before a booking. Local SMS stays in the demo outbox.", "Watoa huduma waliothibitisha hupokea kumbusho moja ndani ya saa 24 kabla ya huduma. SMS za ndani zinabaki kwenye daftari la majaribio.")}</p>
    {!bookings.length && <p>{t("No active assignments for this date.", "Hakuna kazi za tarehe hii.")}</p>}{bookings.map(b => <div className="ledger-row" key={b.id}><strong>{time(b.start_time)} EAT</strong><div><strong>{api.state.providers.find(p => p.id === b.provider_id)?.name}</strong><p>{b.reference} · {money(b.cost_minor, b.currency)}</p></div><Badge status={b.status} /><span className="fine">{api.state.communications?.filter(c => c.journey_id === b.journey_id && c.provider_id === b.provider_id).at(0)?.status ?? t("No message yet", "Hakuna ujumbe bado")}</span></div>)}
  </section>;
}
