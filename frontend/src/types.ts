export type RouteRow = {
  route: string;
  origin: string;
  destination: string;
  origin_name: string;
  destination_name: string;
  origin_xy: [number, number];
  destination_xy: [number, number];
  fare: number | null;
  lowest_fare: number | null;
  index: number | null;
  available: boolean;
  airlines: string[];
};

export type DashboardData = {
  data_mode: "demo" | "live" | "mixed" | "empty";
  source: string | null;
  index_sources: string[];
  base_start: string | null;
  base_end: string | null;
  missing_airlines: string[];
  reference_date: string | null;
  latest_date: string | null;
  collection_date: string | null;
  latest_collection_has_no_index: boolean;
  collection_statuses: Record<string, number>;
  horizon: number;
  route: string;
  airline: string;
  available_airlines: string[];
  source_ids: string[];
  summary: {
    index: number | null;
    change_points: number | null;
    observations: number;
    valid_quotes: number;
    coverage: number;
    total_routes: number;
  };
  trend: Array<{ date: string; index: number; coverage: number; estimated: number; total_routes: number }>;
  routes: RouteRow[];
  horizons: Array<{ horizon: number; fare: number | null; date: string | null }>;
  statuses: Record<string, number>;
};
