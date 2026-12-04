import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Language = "en" | "sw";
const Locale = createContext({ language: "en" as Language, toggle: () => {}, t: (en: string, sw: string) => en || sw });
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    try { return localStorage.getItem("safari-language") === "sw" ? "sw" : "en"; } catch { return "en"; }
  });
  useEffect(() => {
    document.documentElement.lang = language;
    try { localStorage.setItem("safari-language", language); } catch { /* Storage is optional. */ }
  }, [language]);
  return <Locale.Provider value={{ language, toggle: () => setLanguage(l => l === "en" ? "sw" : "en"), t: (en, sw) => language === "sw" ? sw : en }}>{children}</Locale.Provider>;
}
export const useLocale = () => useContext(Locale);

const swLabels: Record<string, string> = {
  "Hotels & rooms":"Hoteli na vyumba","Places & local guides":"Maeneo na miongozo",
  Home: "Mwanzo", Experiences: "Huduma za safari", Explore: "Gundua", "AI Concierge": "Msaidizi wa safari", "Plan a trip": "Panga safari", "My journey": "Safari yangu",
  Bookings: "Nafasi zilizohifadhiwa", "Payments & receipts": "Malipo na risiti",
  "SAFARI Partner": "Mshirika wa SAFARI", "SAFARI Command": "Usimamizi wa SAFARI",
  "Recovery center": "Marekebisho ya safari", "Experience the demo": "Jaribu mfano",
 "Operations overview": "Muhtasari wa shughuli",
  "Partner workspace": "Eneo la mshirika", "Self-healing journeys": "Safari zinazoendelea",
  "The connected journey": "Safari iliyounganishwa", "Safety center": "Kituo cha usalama",
  "System & integrations": "Mfumo na miunganisho", "DISCOVER & GO": "GUNDUA NA SAFIRI",
  "THE CONNECTED ECOSYSTEM": "MTANDAO WA HUDUMA", "Demonstration account": "Akaunti ya majaribio",
  "Travel with peace of mind": "Safiri kwa amani", "Your safety center": "Kituo chako cha usalama",
  "confirmed": "imethibitishwa", "completed": "imekamilika", "recovered": "imerekebishwa",
  "pending provider": "inasubiri mtoa huduma", "canceled": "imeghairiwa", "declined": "imekataliwa",
  "draft": "rasimu", "planned": "imepangwa", "disrupted": "imetatizika", "pending": "inasubiri",
  "awaiting provider": "inasubiri mtoa huduma", "awaiting traveler approval": "inasubiri idhini ya msafiri",
};
export function useLabel() {
  const { language } = useLocale();
  return (text: string) => language === "sw" ? swLabels[text] ?? text : text;
}
