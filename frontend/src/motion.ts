import { useSyncExternalStore } from "react";
export const MOTION_EVENT = "aerostat-motion-change";
export const MOTION_EASE = "cubic-bezier(.22,1,.36,1)";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function savedPause() { try { return sessionStorage.getItem("aerostat-motion-paused") === "true"; } catch { return false; } }
export function applyMotionPreference() { document.documentElement.dataset.motion = savedPause() || reducedMotion.matches ? "paused" : "full"; }
export function isMotionEnabled() { return !reducedMotion.matches && document.documentElement.dataset.motion !== "paused"; }
export function setMotionPaused(paused: boolean) {
  try { sessionStorage.setItem("aerostat-motion-paused", String(paused)); } catch { /* Storage is optional. */ }
  document.documentElement.dataset.motion = paused || reducedMotion.matches ? "paused" : "full";
  window.dispatchEvent(new Event(MOTION_EVENT));
}
function subscribe(callback: () => void) {
  const preference = () => { applyMotionPreference(); callback(); };
  reducedMotion.addEventListener("change", preference); window.addEventListener(MOTION_EVENT, callback);
  return () => { reducedMotion.removeEventListener("change", preference); window.removeEventListener(MOTION_EVENT, callback); };
}
export function useMotionEnabled() { return useSyncExternalStore(subscribe, isMotionEnabled, () => false); }
