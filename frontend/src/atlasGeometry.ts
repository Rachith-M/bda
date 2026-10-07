import { INDIA_LANDS } from "./indiaContours";
export { INDIA_LANDS } from "./indiaContours";

// Both renderers share these reference-derived contours. Surface heights and
// moving markers are illustrative, never terrain or live flight data.
export const INDIA_OUTLINE = INDIA_LANDS[0];
export const INDIA_POINTS = INDIA_LANDS.flat();
export const INDIA_VIEWBOX = "4 0 96 102";
export const INDIA_PATH = INDIA_LANDS.map(land => land.map(([x,y],i) => `${i ? "L" : "M"}${x} ${y}`).join(" ") + " Z").join(" ");
export const INDIA_BOUNDS = {
  minX: Math.min(...INDIA_POINTS.map(p => p[0])), maxX: Math.max(...INDIA_POINTS.map(p => p[0])),
  minY: Math.min(...INDIA_POINTS.map(p => p[1])), maxY: Math.max(...INDIA_POINTS.map(p => p[1])),
};

export function insideOutline(x: number, y: number) {
  return INDIA_LANDS.some(land => {
    let inside = false;
    for (let i = 0, j = land.length - 1; i < land.length; j = i++) {
      const [xi, yi] = land[i], [xj, yj] = land[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  });
}

// Calibrated to the reference; API projection coordinates remain untouched.
export const AIRPORT_POSITIONS: Record<string, [number, number]> = {
  DEL: [34.9, 32.4], BOM: [23.3, 66.1], BLR: [36.3, 81.8],
  HYD: [39.8, 69.9], CCU: [69.4, 53.1],
};
export const airportPosition = (code: string, fallback: [number, number]): [number, number] => AIRPORT_POSITIONS[code] || fallback;
export const schematicPosition = ([x, y]: [number, number]): [number, number] => [(x - 50) * .115, (y - 49) * .115];
export const easeOutCubic = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
