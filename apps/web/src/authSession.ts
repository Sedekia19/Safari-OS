/** Supabase Auth REST client. Tokens stay in memory; authorization remains in FastAPI.
 * Contract: https://github.com/supabase/auth/blob/master/openapi.yaml
 */
import { createLocalSession } from "./localAuth.ts";

export interface AuthConfig {
  url: string;
  publicKey: string;
}
export interface Membership {
  id: string;
  role: string;
  display_name?: string;
  provider_id?: string | null;
}
interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
}
interface Session {
  token: string;
  refreshToken: string;
  expiresAt: number;
  member: Membership;
}
export function readAuthConfig(
  env: Record<string, string | boolean | undefined>,
) {
  const url = String(env.VITE_SUPABASE_URL ?? "").trim(),
    publicKey = String(env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  if (!url && !publicKey) return { enabled: false, config: null, error: "" };
  if (!url || !publicKey)
    return {
      enabled: true,
      config: null,
      error:
        "Both the Supabase project URL and public anon key must be configured.",
    };
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" &&
      !(
        parsed.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(parsed.hostname)
      )
    )
      throw new Error();
    if (parsed.username || parsed.password || parsed.search || parsed.hash)
      throw new Error();
    if (publicKey.startsWith("sb_secret_"))
      return {
        enabled: true,
        config: null,
        error:
          "A secret key cannot be used in the browser. Configure the public publishable or anon key.",
      };
    if (publicKey.split(".").length === 3) {
      const payload = JSON.parse(
        atob(publicKey.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")),
      );
      if (payload.role && payload.role !== "anon")
        return {
          enabled: true,
          config: null,
          error: "Only the public anon key may be used in the browser.",
        };
    }
    return {
      enabled: true,
      config: { url: url.replace(/\/+$/, ""), publicKey },
      error: "",
    };
  } catch {
    return {
      enabled: true,
      config: null,
      error:
        "The Supabase URL or public key is invalid. Use HTTPS for a hosted project.",
    };
  }
}
export function createAuthSession(
  config: AuthConfig,
  fetcher: typeof fetch = fetch,
  clock: () => number = Date.now,
) {
  let current: Session | null = null,
    refreshing: Promise<string> | null = null,
    revision = 0;
  const listeners = new Set<() => void>();
  function changed() {
    for (const fn of listeners) fn();
  }
  async function verify(token: string): Promise<Membership> {
    const response = await fetcher("/api/auth", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok)
      throw new Error(
        response.status === 403
          ? "This identity is not enrolled in SAFARI OS. Ask your organization administrator for access."
          : "The API could not verify this session. Check that production authentication is configured.",
      );
    const member = (await response.json()) as Membership;
    if (
      !member.id ||
      !["traveler", "provider", "ops", "superadmin"].includes(member.role)
    )
      throw new Error(
        "The server returned no authorized SAFARI OS membership.",
      );
    return member;
  }
  async function exchange(
    grant: "password" | "refresh_token",
    body: Record<string, string>,
    generation: number,
  ) {
    const response = await fetcher(
      `${config.url}/auth/v1/token?grant_type=${grant}`,
      {
        method: "POST",
        headers: {
          apikey: config.publicKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    if (!response.ok)
      throw new Error(
        response.status === 429
          ? "Too many sign-in attempts. Please wait before trying again."
          : grant === "password"
            ? "Sign-in failed. Check your email and password."
            : "Your session expired. Please sign in again.",
      );
    const result = (await response.json()) as TokenResponse;
    const expiresAt =
      Number(result.expires_at) * 1000 ||
      clock() + Number(result.expires_in) * 1000;
    if (
      !result.access_token ||
      !result.refresh_token ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= clock()
    )
      throw new Error("Authentication returned an invalid or expired session.");
    const member = await verify(result.access_token);
    if (generation !== revision)
      throw new Error("The session changed. Please sign in again.");
    current = {
      token: result.access_token,
      refreshToken: result.refresh_token,
      expiresAt,
      member,
    };
    changed();
    return result.access_token;
  }
  return {
    getMember: () => current?.member ?? null,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async signIn(email: string, password: string) {
      const generation = ++revision;
      current = null;
      changed();
      try {
        return await exchange(
          "password",
          { email: email.trim(), password },
          generation,
        );
      } catch (error) {
        if (generation === revision) {
          current = null;
          changed();
        }
        throw error;
      }
    },
    async getAccessToken() {
      if (!current) throw new Error("Sign in to your SAFARI OS account.");
      if (current.expiresAt - clock() > 60_000) return current.token;
      if (!refreshing) {
        const generation = revision,
          token = current.refreshToken;
        refreshing = exchange(
          "refresh_token",
          { refresh_token: token },
          generation,
        )
          .catch((error) => {
            if (generation === revision) {
              current = null;
              changed();
            }
            throw error;
          })
          .finally(() => {
            refreshing = null;
          });
      }
      return refreshing;
    },
    async signOut() {
      const previous = current;
      revision++;
      current = null;
      changed();
      try {
        if (previous)
          await fetcher(`${config.url}/auth/v1/logout?scope=local`, {
            method: "POST",
            headers: {
              apikey: config.publicKey,
              Authorization: `Bearer ${previous.token}`,
            },
          });
      } catch {
        /* The browser session is cleared even if revocation cannot be reached. */
      }
    },
  };
}
const environment =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | boolean | undefined>;
    }
  ).env ?? {};
export const authConfiguration = readAuthConfig(environment);
export const productionAuth = authConfiguration.config
  ? createAuthSession(authConfiguration.config)
  : null;
export const localAuth = createLocalSession();
export const accountAuth = authConfiguration.enabled ? productionAuth : localAuth;
/** Presentation guard only. The API independently checks every resource and mutation. */
export function authorizedPage(
  role: string | undefined,
  requested: string,
): string {
  if (!role) return requested;
  const allowed: Record<string, string[]> = {
    traveler: [
      "explore",
      "experiences",
      "stays",
      "places",
      "concierge",
      "journey",
      "bookings",
      "payments",
      "safety",
      "settings",
    ],
    provider: ["partner", "settings"],
    ops: ["command", "recovery", "settings"],
    superadmin: ["command", "recovery", "settings"],
  };
  const choices = allowed[role] ?? [];
  return choices.includes(requested) ? requested : (choices[0] ?? "settings");
}
