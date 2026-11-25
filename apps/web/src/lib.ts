export function money(minor: number, currency = "USD") {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "TZS" ? 0 : 2,
  }).format(minor / 100);
}
export function time(value: string) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Dar_es_Salaam",
      });
}
export function label(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}
export function isConfirmed(status: string) {
  return ["CONFIRMED", "COMPLETED"].includes(status);
}
export function isPending(status: string) {
  return ["REQUESTED", "PENDING_PROVIDER", "DRAFT"].includes(status);
}
export function progress(status: string) {
  return (
    (
      {
        DISRUPTION_DETECTED: 0,
        EVALUATING: 1,
        OPTIONS_AVAILABLE: 2,
        AWAITING_TRAVELER_APPROVAL: 2,
        APPROVED: 3,
        REQUESTING_REPLACEMENT: 3,
        AWAITING_PROVIDER: 4,
        RECOVERED: 5,
      } as Record<string, number>
    )[status] ?? 0
  );
}
export const defaultPrompt =
  "I have $100 and six hours in Zanzibar. I want a cultural experience, authentic local food, and a sunset activity.";
export const destinationImages = {
  Zanzibar: "/zanzibar-hero.jpg",
  Arusha:
    "https://images.unsplash.com/photo-1516026672322-bc52d61a55d5?auto=format&fit=crop&w=900&q=80",
  Moshi:
    "https://images.unsplash.com/photo-1609198092458-38a293c7ac4b?auto=format&fit=crop&w=900&q=80",
  "Dar es Salaam":
    "https://images.unsplash.com/photo-1535338454770-8be927b5a00b?auto=format&fit=crop&w=900&q=80",
};
