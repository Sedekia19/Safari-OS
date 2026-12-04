import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import AuthGate from "./AccountGate";
import { LocaleProvider } from "./Locale";
import { LiveSafetyProvider } from "./LiveSafety";
import "./modular.css";
import "./hospitality.css";
import "./travel.css";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LocaleProvider><AuthGate>
      <LiveSafetyProvider><App /></LiveSafetyProvider>
    </AuthGate></LocaleProvider>
  </React.StrictMode>,
);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
