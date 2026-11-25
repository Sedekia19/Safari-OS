import type { APIRequestContext } from '@playwright/test';
/** Keep repeatable tests within real demo capacity, without deleting persisted records. */
export async function unusedDateRequest(request: APIRequestContext, headers: Record<string,string>, prompt: string) {
  const response = await request.get('/api/state', { headers });
  if (!response.ok()) throw new Error(`Cannot inspect demo fixture dates: ${response.status()}`);
  const state = await response.json() as { journeys: { date: string }[] };
  const used = new Set(state.journeys.map(journey => journey.date));
  for (let days = 2; days < 85; days++) {
    const date = new Date(Date.now() + days * 86_400_000).toISOString().slice(0,10);
    if (!used.has(date)) return `${prompt} Travel date: ${date}.`;
  }
  throw new Error('Dedicated demonstration dataset has no unused fixture date in its availability window.');
}
