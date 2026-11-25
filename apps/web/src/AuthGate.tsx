import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Compass,
  LockKeyhole,
  LogOut,
  LoaderCircle,
  AlertTriangle,
} from "lucide-react";
import { authConfiguration, productionAuth } from "./authSession";
import "./AuthGate.css";
export default function AuthGate({ children }: { children: ReactNode }) {
  const [member, setMember] = useState(productionAuth?.getMember() ?? null),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const client = productionAuth;
    if (!client) return;
    return client.subscribe(() => setMember(client.getMember()));
  }, []);
  useEffect(() => {
    const client = productionAuth;
    if (!member || !client) return;
    const refresh = () =>
      void client
        .getAccessToken()
        .catch((e) =>
          setError(e instanceof Error ? e.message : "Please sign in again."),
        );
    const timer = window.setInterval(refresh, 30_000);
    return () => clearInterval(timer);
  }, [member]);
  if (!authConfiguration.enabled) return children;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!productionAuth) return;
    setBusy(true);
    setError("");
    try {
      await productionAuth.signIn(email, password);
      setPassword("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Sign-in could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (member)
    return (
      <>
        <div className="production-session">
          <span>
            <LockKeyhole size={14} />
            Signed in as {member.display_name ?? member.id} · {member.role}
          </span>
          <button
            onClick={() => {
              setError("");
              void productionAuth?.signOut();
              try {
                localStorage.removeItem(`safari-itinerary-v1:${member.id}`);
                localStorage.removeItem("safari-itinerary-v1");
              } catch {
                /* Storage is optional. */
              }
            }}
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
        {children}
      </>
    );
  return (
    <main className="auth-gate">
      <section className="auth-story">
        <span className="auth-brand">
          <Compass size={29} />
          SAFARI OS
        </span>
        <div>
          <span className="eyebrow">
            EVERY JOURNEY. EVERY LANGUAGE. EVERY PHONE.
          </span>
          <h1>
            Keep every journey
            <br />
            working beautifully.
          </h1>
          <p>Sign in to your organization’s connected travel space.</p>
        </div>
        <small>
          Your identity and organization membership are verified by the backend.
        </small>
      </section>
      <section className="auth-card card">
        <span className="auth-lock">
          <LockKeyhole size={25} />
        </span>
        <h2>Welcome to your travel space.</h2>
        <p>Use your enrolled SAFARI OS account.</p>
        {authConfiguration.error ? (
          <div className="auth-error" role="alert">
            <AlertTriangle size={17} />
            {authConfiguration.error}
          </div>
        ) : (
          <form onSubmit={(e) => void submit(e)}>
            <label>
              Email address
              <input
                aria-label="Sign-in email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <input
                aria-label="Sign-in password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <div className="auth-error" role="alert">
                <AlertTriangle size={17} />
                {error}
              </div>
            )}
            <button className="button" disabled={busy} type="submit">
              {busy && <LoaderCircle size={16} className="spin" />}
              {busy ? "Verifying your session…" : "Sign in"}
            </button>
          </form>
        )}
        <p className="auth-privacy">
          Your password is sent only to the configured Supabase project. Tokens
          stay in this tab’s memory. Reloading requires sign-in again. Access
          must be provisioned by your organization.
        </p>
      </section>
    </main>
  );
}
