import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { LocateFixed, MapPin, Minus, Plus, X } from "lucide-react";
import type { Journey, Provider } from "./types";
import "./JourneyMap.css";

interface JourneyMapProps {
  journey?: Journey;
  providers?: Provider[];
  compact?: boolean;
}
interface MapPoint {
  id: string;
  title: string;
  lat: number;
  lng: number;
  status: string;
  start?: string;
  provider: boolean;
}
interface View {
  x: number;
  y: number;
  zoom: number;
}
interface Size {
  width: number;
  height: number;
}
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
function project(lat: number, lng: number) {
  const sin = Math.sin((clamp(lat, -85.0511, 85.0511) * Math.PI) / 180);
  return {
    x: (lng + 180) / 360,
    y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI),
  };
}
function fitted(points: MapPoint[], size: Size): View {
  const coords = points.map((p) => project(p.lat, p.lng));
  if (!coords.length) return { ...project(-6.1659, 39.2026), zoom: 13 };
  const minX = Math.min(...coords.map((p) => p.x)),
    maxX = Math.max(...coords.map((p) => p.x));
  const minY = Math.min(...coords.map((p) => p.y)),
    maxY = Math.max(...coords.map((p) => p.y));
  const z = Math.floor(
    Math.log2(
      Math.min(
        Math.max(100, size.width - 130) /
          (Math.max(maxX - minX, 0.000008) * 256),
        Math.max(100, size.height - 150) /
          (Math.max(maxY - minY, 0.000008) * 256),
      ),
    ),
  );
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom: clamp(z, 3, 16) };
}
function statusClass(status: string) {
  if (["CANCELED", "DISRUPTED", "DECLINED", "FAILED"].includes(status))
    return "disrupted";
  if (["CONFIRMED", "COMPLETED"].includes(status)) return "confirmed";
  if (["REPLACEMENT_PROPOSED", "PROPOSED"].includes(status)) return "proposed";
  return "pending";
}
function clock(value?: string) {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Dar_es_Salaam",
      });
}

/** A small slippy map with real Web Mercator coordinates. Connections are never presented as road routes. */
export default function JourneyMap({
  journey,
  providers = [],
  compact = false,
}: JourneyMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    view: View;
    moved: boolean;
  } | null>(null);
  const [size, setSize] = useState<Size>({
    width: 640,
    height: compact ? 300 : 390,
  });
  const [view, setView] = useState<View>({
    ...project(-6.1659, 39.2026),
    zoom: 13,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [tileError, setTileError] = useState(false);
  const points = useMemo<MapPoint[]>(() => {
    const activities = journey?.activities ?? [];
    const source: MapPoint[] = activities.length
      ? activities.map((a) => ({
          id: a.id,
          title: a.title,
          lat: a.lat,
          lng: a.lng,
          status: a.status,
          start: a.start_time,
          provider: false,
        }))
      : providers
          .filter((p) => p.destination === (journey?.destination ?? "Zanzibar"))
          .map((p) => ({
            id: p.id,
            title: p.name,
            lat: p.lat,
            lng: p.lng,
            status: "AVAILABLE",
            provider: true,
          }));
    return source.filter(
      (p) =>
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lng) &&
        Math.abs(p.lat) <= 90 &&
        Math.abs(p.lng) <= 180,
    );
  }, [journey, providers]);
  const shapeKey = points.map((p) => `${p.id}:${p.lat}:${p.lng}`).join("|");
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setSize({ width: rect.width, height: rect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    setView(fitted(points, size));
    setSelected(null);
    // Refitting only when geometry or available map space changes preserves manual pan on event updates.
  }, [shapeKey, size.width, size.height]);
  const scale = 256 * 2 ** view.zoom;
  const screen = (p: MapPoint) => {
    const world = project(p.lat, p.lng);
    return {
      x: (world.x - view.x) * scale + size.width / 2,
      y: (world.y - view.y) * scale + size.height / 2,
    };
  };
  const left = view.x * scale - size.width / 2,
    top = view.y * scale - size.height / 2;
  const tiles: { x: number; y: number; key: string; url: string }[] = [];
  for (
    let x = Math.floor(left / 256);
    x <= Math.floor((left + size.width) / 256);
    x++
  ) {
    for (
      let y = Math.floor(top / 256);
      y <= Math.floor((top + size.height) / 256);
      y++
    ) {
      const count = 2 ** view.zoom;
      if (y < 0 || y >= count) continue;
      const tileX = ((x % count) + count) % count;
      tiles.push({
        x: x * 256 - left,
        y: y * 256 - top,
        key: `${view.zoom}/${x}/${y}`,
        url: `https://tile.openstreetmap.org/${view.zoom}/${tileX}/${y}.png`,
      });
    }
  }
  function startDrag(e: ReactPointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button,a")) return;
    drag.current = { x: e.clientX, y: e.clientY, view, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveDrag(e: ReactPointerEvent<HTMLDivElement>) {
    const previous = drag.current;
    if (!previous) return;
    const dx = e.clientX - previous.x,
      dy = e.clientY - previous.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) previous.moved = true;
    setView({
      ...previous.view,
      x: previous.view.x - dx / scale,
      y: clamp(previous.view.y - dy / scale, 0, 1),
    });
  }
  const active = points.find((p) => p.id === selected);
  return (
    <section
      className={`journey-map${compact ? " journey-map--compact" : ""}`}
      aria-label="Journey map"
    >
      <div
        className="journey-map__surface"
        ref={container}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          const shifts: Record<string, [number, number]> = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          };
          const shift = shifts[e.key];
          if (shift) {
            e.preventDefault();
            setView((v) => ({
              ...v,
              x: v.x + (shift[0] * 65) / scale,
              y: clamp(v.y + (shift[1] * 65) / scale, 0, 1),
            }));
          }
        }}
        tabIndex={0}
        aria-label="Interactive map. Drag to pan, use arrow keys to move, or use zoom controls."
      >
        <svg
          className="journey-map__canvas"
          viewBox={`0 0 ${size.width} ${size.height}`}
          aria-hidden="true"
        >
          <defs>
            <pattern
              id={`grid-${compact ? "compact" : "full"}`}
              width="64"
              height="64"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M64 0H0V64"
                fill="none"
                stroke="#b1d7cf"
                strokeWidth=".7"
              />
            </pattern>
            <filter id={`shadow-${compact ? "compact" : "full"}`}>
              <feDropShadow dx="0" dy="3" stdDeviation="4" floodOpacity=".15" />
            </filter>
          </defs>
          <rect width="100%" height="100%" fill="#dcece5" />
          <rect
            width="100%"
            height="100%"
            fill={`url(#grid-${compact ? "compact" : "full"})`}
          />
          {tiles.map((tile) => (
            <image
              key={tile.key}
              href={tile.url}
              x={tile.x}
              y={tile.y}
              width="256"
              height="256"
              onError={() => setTileError(true)}
            />
          ))}
          {journey &&
            points.slice(1).map((p, i) => {
              const a = screen(points[i]),
                b = screen(p);
              const disrupted =
                statusClass(p.status) === "disrupted" ||
                statusClass(points[i].status) === "disrupted";
              return (
                <g key={`line-${p.id}`}>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="white"
                    strokeWidth="6"
                  />
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={disrupted ? "#ce6c43" : "#267a59"}
                    strokeWidth="3"
                    strokeDasharray="6 7"
                  />
                </g>
              );
            })}
        </svg>
        <div className="journey-map__destination">
          <MapPin size={13} />
          {journey?.destination ?? "Zanzibar"}, Tanzania
        </div>
        <div
          className="journey-map__controls"
          role="group"
          aria-label="Map controls"
        >
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() =>
              setView((v) => ({ ...v, zoom: clamp(v.zoom + 1, 3, 18) }))
            }
            disabled={view.zoom === 18}
          >
            <Plus size={17} />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() =>
              setView((v) => ({ ...v, zoom: clamp(v.zoom - 1, 3, 18) }))
            }
            disabled={view.zoom === 3}
          >
            <Minus size={17} />
          </button>
          <button
            type="button"
            aria-label="Fit journey locations"
            onClick={() => setView(fitted(points, size))}
          >
            <LocateFixed size={17} />
          </button>
        </div>
        {points.map((p, i) => {
          const position = screen(p);
          return (
            <button
              key={p.id}
              className={`journey-map__marker journey-map__marker--${statusClass(p.status)}${selected === p.id ? " is-selected" : ""}`}
              style={{ left: position.x, top: position.y }}
              type="button"
              aria-label={`${i + 1}. ${p.title}, ${p.status.toLowerCase().replaceAll("_", " ")}`}
              onClick={() => setSelected(selected === p.id ? null : p.id)}
            >
              {p.provider ? <MapPin size={16} /> : i + 1}
            </button>
          );
        })}
        {!points.length && (
          <div className="journey-map__empty">
            <MapPin size={24} />
            <strong>Your journey starts here</strong>
            <span>Plan a trip to see your experiences on the map.</span>
          </div>
        )}
        {active && (
          <div className="journey-map__detail" role="status">
            <div>
              <span
                className={`journey-map__tag journey-map__tag--${statusClass(active.status)}`}
              >
                {active.status.toLowerCase().replaceAll("_", " ")}
              </span>
              <strong>{active.title}</strong>
              <span>
                {clock(active.start)}
                {active.start ? " EAT · " : ""}
                {active.lat.toFixed(4)}°, {active.lng.toFixed(4)}°
              </span>
              <small>Fictional demonstration provider</small>
            </div>
            <button
              type="button"
              aria-label="Close location details"
              onClick={() => setSelected(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <a
          className="journey-map__attribution"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors
        </a>
      </div>
      <footer className="journey-map__footer">
        <span>
          <i className="journey-map__key" />
          Straight-line connections · not road routes
        </span>
        <span>
          {tileError
            ? "Tiles unavailable · coordinate view"
            : "Drag to explore"}
        </span>
      </footer>
    </section>
  );
}
