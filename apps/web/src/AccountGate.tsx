import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, Compass, Globe2, LoaderCircle, LockKeyhole, LogOut, ShieldCheck } from "lucide-react";
import { accountAuth, authConfiguration, localAuth } from "./authSession";
import { useLocale } from "./Locale";
import "./AuthGate.css";

export default function AccountGate({ children }: { children: ReactNode }) {
  const { t, toggle, language } = useLocale();
  const [member, setMember] = useState(accountAuth?.getMember() ?? null),
    [ready, setReady] = useState(authConfiguration.enabled),
    [register, setRegister] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("ref")), [referral, setReferral] = useState(() => typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("ref") ?? ""), [name, setName] = useState(""),
    [email, setEmail] = useState(""), [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""), [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const unsubscribe = accountAuth?.subscribe(() => { if (alive) setMember(accountAuth?.getMember() ?? null); });
    if (!authConfiguration.enabled) void localAuth.restore()
      .catch(() => { if (alive) setError("Unable to reach the sign-in service. Please try again."); })
      .finally(() => { if (alive) setReady(true); });
    return () => { alive = false; unsubscribe?.(); };
  }, []);
  useEffect(() => {
    if (!member || !accountAuth || !authConfiguration.enabled) return;
    const client = accountAuth;
    const timer = window.setInterval(() => void client.getAccessToken().catch(() => setError("Please sign in again.")), 30_000);
    return () => clearInterval(timer);
  }, [member]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountAuth) return;
    setError("");
    if (register && password !== confirmation) { setError(t("Passwords do not match.", "Nywila hazifanani.")); return; }
    setBusy(true);
    try {
      if (register) await localAuth.register(email, password, name, referral || undefined);
      else await accountAuth.signIn(email, password);
      setPassword(""); setConfirmation("");
      try { localStorage.removeItem("safari-itinerary-v1"); } catch { /* Optional storage. */ }
    } catch (error) { setError(error instanceof Error ? error.message : t("Sign-in failed.", "Imeshindikana kuingia.")); }
    finally { setBusy(false); }
  }
  async function signOut() {
    if (!accountAuth || !member) return;
    setBusy(true); setError("");
    try {
      const id = member.id;
      await accountAuth.signOut();
      try { localStorage.removeItem(`safari-itinerary-v1:${id}`); localStorage.removeItem("safari-itinerary-v1"); } catch { /* Optional storage. */ }
    } catch (error) { setError(error instanceof Error ? error.message : "Please try signing out again."); }
    finally { setBusy(false); }
  }
  if (!ready) return <main className="auth-loading" role="status"><LoaderCircle className="spin" />{t("Checking your session…", "Inakagua akaunti yako…")}</main>;
  if (member) return <><div className="production-session"><span><ShieldCheck size={15} />{member.display_name ?? member.id}</span><button disabled={busy} onClick={() => void signOut()}><LogOut size={15} />{t("Sign out", "Ondoka")}</button>{error && <span role="alert">{error}</span>}</div>{children}</>;
  return <main className="auth-gate">
    <section className="auth-story"><span className="auth-brand"><Compass size={30} />SAFARI OS</span><div><span className="eyebrow">{t("LOCAL CONNECTIONS. CONTINUOUS JOURNEYS.", "WENYEJI. SAFARI ZINAZOENDELEA.")}</span><h1>{t("Your next journey starts here.", "Safari yako inaanzia hapa.")}</h1><p>{t("Discover local experiences, manage your bookings, and keep your plans moving when things change.", "Gundua huduma za wenyeji, simamia nafasi zako na endeleza mipango inapobadilika.")}</p></div><small><ShieldCheck size={17} />{t("Your bookings belong to your account. Access is checked by the server.", "Nafasi zako ni za akaunti yako. Ruhusa hukaguliwa na seva.")}</small></section>
    <section className="auth-card card"><div className="auth-card-top"><span className="auth-lock"><LockKeyhole size={25} /></span><button type="button" className="auth-language" onClick={toggle} aria-label={t("Switch to Kiswahili", "Switch to English")}><Globe2 size={17} />{language === "en" ? "Kiswahili" : "English"}</button></div><h2>{register ? t("Create your travel account.", "Fungua akaunti ya safari.") : t("Welcome back.", "Karibu tena.")}</h2><p>{register ? t("A personal space for every booking and journey.", "Eneo lako kwa kila nafasi na safari.") : t("Sign in to continue your journey.", "Ingia kuendelea na safari yako.")}</p>
      {authConfiguration.error ? <div className="auth-error" role="alert"><AlertTriangle size={17} />{authConfiguration.error}</div> : <form onSubmit={event => void submit(event)}>
        {register && <label>{t("Full name", "Jina kamili")}<input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={event => setName(event.target.value)} /></label>}
        <label>{t("Email address", "Barua pepe")}<input aria-label="Sign-in email" type="email" required maxLength={254} autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label>{t("Password", "Nenosiri")}<input aria-label="Sign-in password" type="password" required minLength={register ? 10 : 1} maxLength={128} autoComplete={register ? "new-password" : "current-password"} value={password} onChange={event => setPassword(event.target.value)} />{register && <small>{t("Use at least 10 characters.", "Tumia angalau herufi 10.")}</small>}</label>
        {register && <label>{t("Confirm password", "Rudia nenosiri")}<input type="password" required minLength={10} maxLength={128} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label>}
        {register && <label>{t("Referral code (optional)","Msimbo wa rufaa (hiari)")}<input maxLength={30} value={referral} onChange={event=>setReferral(event.target.value)} autoComplete="off" /></label>}
        {error && <div className="auth-error" role="alert"><AlertTriangle size={17} />{error}</div>}
        <button className="button" disabled={busy} type="submit">{busy && <LoaderCircle className="spin" size={17} />}{busy ? t("Please wait…", "Tafadhali subiri…") : register ? t("Create account", "Fungua akaunti") : t("Sign in", "Ingia")}</button>
      </form>}
      {!authConfiguration.enabled && <p className="auth-switch">{register ? t("Already have an account?", "Una akaunti tayari?") : t("New to SAFARI OS?", "Mgeni wa SAFARI OS?")} <button disabled={busy} type="button" onClick={() => { setRegister(value => !value); setError(""); setPassword(""); setConfirmation(""); }}>{register ? t("Sign in", "Ingia") : t("Create account", "Fungua akaunti")}</button></p>}
      <p className="auth-privacy">{authConfiguration.enabled ? t("Use the account enrolled by your organization.", "Tumia akaunti iliyosajiliwa na shirika lako.") : t("New accounts are travelers. Business and operations access is provisioned by an administrator. You stay signed in when you refresh this page.", "Akaunti mpya ni za wasafiri. Msimamizi hutoa ruhusa za biashara na usimamizi. Utaendelea kuwa umeingia ukipakia ukurasa upya.")}</p>
    </section>
  </main>;
}
