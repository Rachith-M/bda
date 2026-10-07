import { flushSync } from "react-dom";
import { isMotionEnabled } from "./motion";

let active: ViewTransition | null = null;
const owners=new WeakMap<HTMLElement,ViewTransition>();
/** Navigation stays live so the persistent GPU scene can choreograph its transition. */
export function transition(update: () => void, source?: HTMLElement | null, reverse = false) {
  if(!source){active?.skipTransition();flushSync(update);return;}
  if (!document.startViewTransition || !isMotionEnabled() || document.visibilityState !== "visible") { update(); return; }
  active?.skipTransition();
  document.documentElement.dataset.transitionKind=source?"ticket":"page";
  if (source && !reverse) source.style.viewTransitionName = "route-identity";
  active = document.startViewTransition(() => {
    if (source) source.style.viewTransitionName = reverse ? "route-identity" : "";
    flushSync(update);
  });
  const current = active;
  if(source)owners.set(source,current);
  document.documentElement.dataset.transitionState="capturing";
  void current.ready.then(()=>{if(active===current)document.documentElement.dataset.transitionState="animating";}).catch(()=>{if(active===current)document.documentElement.dataset.transitionState="fallback";});
  void current.finished.catch(() => {}).finally(() => { if (source&&owners.get(source)===current){source.style.viewTransitionName = "";owners.delete(source);} if (active === current) {active = null;delete document.documentElement.dataset.transitionKind;document.documentElement.dataset.transitionState="idle";} });
}
