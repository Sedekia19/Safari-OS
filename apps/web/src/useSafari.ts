import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, Mutation, Role } from "./types";
import { authConfiguration, accountAuth, localAuth } from "./authSession";
const empty: AppState = {
  journeys: [],
  providers: [],
  bookings: [],
  recoveries: [],
  events: [],
  metrics: {},
  integrations: {},
};
export async function tokenFor() {
  if (!accountAuth) throw new Error(authConfiguration.error || "Sign in is required.");
  return accountAuth.getAccessToken();
}
export async function sessionFetch(path: string, init: RequestInit = {}) {
  const send = async () => {
    const headers = new Headers(init.headers);
    const token = await tokenFor();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(path, { ...init, headers, credentials: "same-origin" });
  };
  const response = await send();
  if (response.status === 401 && !authConfiguration.enabled) {
    localAuth.invalidate();
  }
  return response;
}
export function useSafari(role: Role, providerId?: string) {
  const cacheKey = `safari-itinerary-v1:${accountAuth?.getMember()?.id ?? "signed-out"}`;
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
      const r = await sessionFetch("/api/state", {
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
      if (as !== role || (as === "provider" && pid && pid !== providerId)) {
        setError("Sign in with the required account to perform this action.");
        return null;
      }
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
        const r = await sessionFetch(`/api${path}`, {
          method,
          headers: {
            "Content-Type": "application/json",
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
