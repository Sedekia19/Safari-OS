import type { Membership } from "./authSession.ts";

/** HttpOnly cookies carry the session; JavaScript keeps only the displayed membership. */
export function createLocalSession(fetcher: typeof fetch = (...args) => fetch(...args)) {
  let current: Membership | null = null;
  let revision = 0;
  let restoring: Promise<Membership | null> | null = null;
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach(listener => listener());
  async function verify(generation: number) {
    const response = await fetcher("/api/auth", { credentials: "same-origin", cache: "no-store" });
    if (generation !== revision) return null;
    if (response.status === 401) { current = null; changed(); return null; }
    if (!response.ok) throw new Error("Unable to verify your session. Please try again.");
    const member = await response.json() as Membership;
    if (generation !== revision) return null;
    if (!member.id || !["traveler", "provider", "ops", "superadmin"].includes(member.role)) throw new Error("Your account does not have authorized access.");
    current = member; changed(); return member;
  }
  async function submit(path: string, body: Record<string, string>) {
    const generation = ++revision;
    const response = await fetcher(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(typeof data.detail === "string" ? data.detail : "Check your details and try again.");
    }
    const member = await verify(generation);
    if (!member) throw new Error("Your session changed. Please sign in again.");
    return "";
  }
  return {
    getMember: () => current,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    restore() {
      if (!restoring) restoring = verify(revision).finally(() => { restoring = null; });
      return restoring;
    },
    signIn: (email: string, password: string) => submit("/api/auth/login", { email: email.trim(), password }),
    register: (email: string, password: string, display_name: string, referral_code?: string) => submit("/api/auth/register", { email: email.trim(), password, display_name: display_name.trim(), ...(referral_code ? {referral_code:referral_code.trim().toUpperCase()} : {}) }),
    async getAccessToken() { if (!current) throw new Error("Sign in to your SAFARI OS account."); return ""; },
    invalidate() { revision++; current = null; changed(); },
    async signOut() {
      revision++;
      const response = await fetcher("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw new Error("Sign-out could not be completed. Please try again.");
      current = null; changed();
    },
  };
}
