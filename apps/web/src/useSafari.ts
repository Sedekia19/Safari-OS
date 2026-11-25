import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, Mutation, Role } from "./types";
import { authConfiguration, productionAuth } from "./authSession";
const empty: AppState = {
  journeys: [],
  providers: [],
  bookings: [],
  recoveries: [],
  events: [],
  metrics: {},
  integrations: {},
};
const tokens = new Map<string, string>();
export async function tokenFor(role: Role, providerId?: string) {
  if (authConfiguration.enabled) {
    if (!productionAuth) throw new Error(authConfiguration.error);
    return productionAuth.getAccessToken();
  }
  const key = `${role}:${providerId ?? ""}`;
  if (tokens.has(key)) return tokens.get(key)!;
  const r = await fetch("/api/auth/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role,
      ...(providerId ? { provider_id: providerId } : {}),
    }),
  });
  const d = await r.json();
  if (!r.ok)
    throw new Error(
      typeof d.detail === "string"
        ? d.detail
        : "Demo authentication unavailable. Configure production sign-in on the API.",
    );
  const token = d.token ?? d.access_token;
  if (!token) throw new Error("Authentication returned no session.");
  tokens.set(key, token);
  return token as string;
}
export function useSafari(role: Role, providerId?: string) {
  const cacheKey = authConfiguration.enabled
    ? `safari-itinerary-v1:${productionAuth?.getMember()?.id ?? "signed-out"}`
    : "safari-itinerary-v1";
  const [state, setState] = useState<AppState>(empty),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [online, setOnline] = useState(navigator.onLine),
    [synced, setSynced] = useState(""),
    [connected, setConnected] = useState(false);
  const alive = useRef(true),
    epoch = useRef(0),
    errorKind = useRef("");
  const refresh = useCallback(async () => {
    const generation = epoch.current;
    if (!navigator.onLine) {
      setLoading(false);
      setConnected(false);
      return;
    }
    try {
      const token = await tokenFor(role, providerId);
      const r = await fetch("/api/state", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!r.ok)
        throw new Error(
          `Could not synchronize (${r.status}). Reload to renew your session.`,
        );
      const d = (await r.json()) as AppState;
      if (!alive.current || generation !== epoch.current) return;
      setState(d);
      setConnected(true);
      setLoading(false);
      if (errorKind.current === "sync") {
        setError("");
        errorKind.current = "";
      }
      const at = new Date().toISOString();
      setSynced(at);
      if (role === "traveler")
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({
              state: {
                ...d,
                providers: d.providers.map((p) => ({ ...p, phone: undefined })),
                communications: [],
                communication_events: [],
              },
              synced: at,
            }),
          );
        } catch {
          /* Storage may be unavailable. */
        }
    } catch (e) {
      if (alive.current && generation === epoch.current) {
        errorKind.current = "sync";
        setConnected(false);
        setLoading(false);
        setError(
          e instanceof Error ? e.message : "The service could not be reached.",
        );
      }
    }
  }, [role, providerId, cacheKey]);
  useEffect(() => {
    epoch.current++;
    alive.current = true;
    setLoading(true);
    setState(empty);
    if (role === "traveler") {
      try {
        const c = JSON.parse(localStorage.getItem(cacheKey) ?? "null");
        if (c) {
          setState(c.state);
          setSynced(c.synced);
          setLoading(false);
        }
      } catch {
        /* Optional cache. */
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2200);
    const on = () => {
        setOnline(true);
        void refresh();
      },
      off = () => {
        setOnline(false);
        setConnected(false);
      };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      alive.current = false;
      clearInterval(timer);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [refresh, role, cacheKey]);
  const action = useCallback(
    async (
      path: string,
      body: unknown,
      as: Role = role,
      pid?: string,
      method: "POST" | "PATCH" = "POST",
    ) => {
      if (!navigator.onLine) {
        setError(
          "Reconnect to submit this action. Your saved itinerary remains available.",
        );
        return null;
      }
      setBusy(true);
      setError("");
      errorKind.current = "action";
      try {
        const token = await tokenFor(
          as,
          pid ?? (as === "provider" ? providerId : undefined),
        );
        const r = await fetch(`/api${path}`, {
          method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
        const d = (await r.json()) as Mutation & { detail?: unknown };
        if (!r.ok)
          throw new Error(
            typeof d.detail === "string"
              ? d.detail
              : JSON.stringify(
                  d.detail ?? "The action could not be completed.",
                ),
          );
        if (d.state) setState(d.state);
        await refresh();
        return d;
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "The action could not be completed.",
        );
        return null;
      } finally {
        setBusy(false);
      }
    },
    [role, providerId, refresh],
  );
  return {
    state,
    loading,
    busy,
    error,
    setError,
    online,
    connected,
    synced,
    refresh,
    action,
  };
}
export type Safari = ReturnType<typeof useSafari>;
