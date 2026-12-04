export type Role = "traveler" | "provider" | "ops";
export interface Provider {
  id: string;
  name: string;
  category: string;
  destination: string;
  description: string;
  price_minor: number;
  currency: string;
  lat: number;
  lng: number;
  languages: string[];
  community_owned: boolean;
  available: boolean;
  capacity: number;
  duration_minutes: number;
  is_demo: boolean;
  phone?: string;
  accessible?: boolean;
  dietary?: string[];
  title?: string;
  services?: { id: string; title: string; duration_minutes: number; prices: Record<string, number> }[];
}
export interface Activity {
  id: string;
  provider_id: string;
  title: string;
  start_time: string;
  end_time: string;
  cost_minor: number;
  currency?: string;
  status: string;
  lat: number;
  lng: number;
  category: string;
  dependencies: string[];
  booking_id?: string;
  booking_reference?: string;
  explanation: string;
  transport_minutes?: number;
}
export interface Budget {
  estimated_minor: number;
  committed_minor: number;
  paid_minor: number;
  remaining_minor: number;
  refunds_minor?: number;
}
export interface Journey {
  id: string;
  title: string;
  destination: string;
  date: string;
  currency: string;
  budget_minor: number;
  status: string;
  request: string;
  activities: Activity[];
  budget: Budget;
  planner_mode?: string;
}
export interface Booking {
  id: string;
  reference: string;
  journey_id: string;
  activity_id: string;
  provider_id: string;
  status: string;
  cost_minor: number;
  currency: string;
  start_time: string;
  end_time: string;
}
export interface RecoveryOption {
  provider_id: string;
  provider_name: string;
  cost_minor: number;
  start_time: string;
  end_time: string;
  savings_minor: number;
  delay_minutes: number;
  explanation: string;
}
export interface Recovery {
  recovered_at?: string;
  id: string;
  journey_id: string;
  activity_id: string;
  status: string;
  reason: string;
  affected_activity_ids: string[];
  options: RecoveryOption[];
  selected_provider_id?: string;
  created_at?: string;
  original?: {
    title: string;
    cost_minor: number;
    start_time: string;
    end_time: string;
  };
}
export interface AppEvent {
  id: string;
  journey_id?: string;
  kind: string;
  title: string;
  detail: string;
  created_at: string;
}
export interface Communication {
  id: string;
  provider_id?: string;
  journey_id?: string;
  direction?: string;
  body?: string;
  text?: string;
  status: string;
  channel?: string;
  created_at?: string;
  mode?: string;
}
export interface AppState {
  is_demo?: boolean;
  user?: { id: string; role: string; display_name: string; provider_id?: string };
  journeys: Journey[];
  providers: Provider[];
  bookings: Booking[];
  recoveries: Recovery[];
  events: AppEvent[];
  metrics: {
    active_journeys?: number;
    [key: string]: number | null | Record<string, number> | undefined;
  };
  integrations: Record<string, unknown>;
  payments?: Payment[];
  refunds?: Refund[];
  communications?: Communication[];
  communication_events?: Communication[];
  impact?: {
    businesses_supported: number;
    recorded_spending: Record<string, number>;
    community_owned_spending: Record<string, number>;
    local_guide_and_food_spending: Record<string, number>;
    explanation: string;
    records: {
      id: string;
      provider_id: string;
      amount_minor: number;
      currency: string;
    }[];
  };
}
export interface Mutation {
  response?: string;
  state?: AppState;
  journey?: Journey;
  detail?: string;
}
export interface Payment {
  id: string; booking_id: string; amount_minor: number; currency: string;
  reference: string; status: string; mode: string; created_at: string;
}
export interface Refund { id: string; payment_id: string; amount_minor: number; status: string; }
