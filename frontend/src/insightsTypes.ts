export type Festival = { id: string; name: string; date: string; start: string; end: string; source: string };
export type Insights = {
  empty: boolean;
  routes: Array<{ route: string; origin_name: string; destination_name: string }>;
  horizons: number[];
  coverage: { first_observed: string; last_observed: string; days: number; fares: number; first_departure: string; last_departure: string; timed_days: number };
  festivals: Festival[];
  typical: Array<{ route: string; horizon: number; median: number }>;
  runway: Array<{ route: string; horizon: number; departure: string; median: number; lowest: number; flights: number; vs_typical: number }>;
  curve: Array<{ route: string; horizon: number; median: number | null; p25: number | null; p75: number | null; departures: number }>;
  curve_window: Record<string, [string, string, number] | null>;
  premiums: Array<{ festival: string; route: string; horizon: number; premium: number; window_median: number; baseline_median: number; peak_departure: string; peak_premium: number; window_days: number; window_size: number; baseline_days: number }>;
  waves: Array<{ festival: string; route: string; horizon: number; offset: number; departure: string; vs_baseline: number }>;
  weekdays: Array<{ route: string; weekday: string; vs_typical: number; departures: number }>;
  airlines: Array<{ route: string; airline: string; vs_route: number; fares: number; cheapest_share: number }>;
  spread: Array<{ route: string; horizon: number; observed: string; min: number; p25: number; median: number; p75: number; max: number; flights: number }>;
  clock: Array<{ hour: number; vs_typical: number | null; flights: number }>;
};
