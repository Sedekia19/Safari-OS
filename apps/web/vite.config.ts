import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
const proxy = {
  "/api": {
    target: process.env.API_INTERNAL_URL || "http://127.0.0.1:8000",
    changeOrigin: true,
  },
};
function offlineShell() {
  return {
    name: "safari-offline-shell",
    apply: "build" as const,
    closeBundle() {
      const dist = resolve("dist");
      const files = [
        "/",
        "/icon.svg",
        "/manifest.webmanifest",
        "/zanzibar-hero.jpg",
        "/arusha-meru.jpg",
        "/moshi-kilimanjaro.jpg",
        "/stone-town-waterfront.jpg",
        "/dar-skyline.jpg",
        "/sample-double-room.jpg",
        "/sample-twin-room.jpg",
        "/sample-homestay-room.jpg",
        "/sample-shared-apartment.jpg",
        ...readdirSync(resolve("public/photos")).filter(f=>/\.jpg$/.test(f)).map(f=>"/photos/"+f),
        ...readdirSync(resolve(dist, "assets"))
          .filter((f) => /\.(js|css|woff2?)$/.test(f))
          .map((f) => "/assets/" + f),
      ];
      const version = createHash("sha256")
        .update(JSON.stringify(files))
        .digest("hex")
        .slice(0, 12);
      writeFileSync(
        resolve(dist, "precache.json"),
        JSON.stringify({ version, files }),
      );
      const path = resolve(dist, "sw.js");
      writeFileSync(
        path,
        readFileSync(path, "utf8").replace("__BUILD_VERSION__", version),
      );
    },
  };
}
export default defineConfig({
  plugins: [react(), tailwindcss(), offlineShell()],
  server: { host: "127.0.0.1", port: 5174, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 4173, proxy },
  build: { sourcemap: false },
});
