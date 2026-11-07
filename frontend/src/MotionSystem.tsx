import { useLayoutEffect, useRef, type RefObject } from "react";
import { isMotionEnabled, MOTION_EASE, useMotionEnabled } from "./motion";

const panels = ".signal-panel,.secondary-grid>section,.quality-grid>section,.method-hero,.method-step,.methodology-notes,.route-page-summary,.historical-panel,.route-explorer,.scope-note,.section-heading";
export function useSiteMotion(root: RefObject<HTMLDivElement | null>, view: string) {
  const enabled = useMotionEnabled();
  useLayoutEffect(() => {
    const shell = root.current;
    if (!enabled || !shell) return;
    const animations = new Set<Animation>(), seen = new WeakSet<Element>();
    const selections=new Set<HTMLElement>();
    const positionSelections=()=>selections.forEach(group=>{
      const active=group.querySelector<HTMLElement>('button.active,button[aria-pressed="true"]');
      if(!active||!group.isConnected)return;
      group.style.setProperty("--selection-x",`${active.offsetLeft}px`);group.style.setProperty("--selection-width",`${active.offsetWidth}px`);
      group.style.setProperty("--selection-y",`${active.offsetTop}px`);group.style.setProperty("--selection-height",`${active.offsetHeight}px`);group.dataset.selectionReady="true";
    });
    const selectionResize=new ResizeObserver(positionSelections);
    let sequence = 0;
    const animate = (element: HTMLElement | SVGElement, frames: Keyframe[], delay = 0, duration = 650) => {
      const animation = element.animate(frames, { duration, delay, easing: MOTION_EASE, fill: "backwards" });
      animations.add(animation); animation.onfinish = () => animations.delete(animation);
    };
    const visibility = new IntersectionObserver(entries => entries.forEach(entry => {
      (entry.target as HTMLElement).dataset.cinemaVisible=String(entry.isIntersecting);
    }), {rootMargin:"30px"});
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        observer.unobserve(element);
        // Finder controls must not move or jump when pointer focus settles an entrance.
        if (element.matches(".route-explorer,.route-portal")) { element.dataset.revealed="true"; continue; }
        if (!isMotionEnabled() || element.contains(document.activeElement)) continue;
        const delay = Number(element.dataset.motionDelay || 0);
        if (element.matches(".booking-column-track>span,.formula-line")) {
          animate(element, [{ transform: "scaleY(.02)", opacity: .3 }, { transform: "scaleY(1)", opacity: 1 }], delay, 850);
        } else if (element.matches(".coverage-meter")) {
          animate(element, [{ strokeDashoffset: "308" }, { strokeDashoffset: element.getAttribute("stroke-dashoffset") || "0" }], delay, 1000);
        } else {
          animate(element, [{ opacity: 0, transform: "translate3d(0,24px,0)" }, { opacity: 1, transform: "translate3d(0,0,0)" }], delay);
        }
        element.dataset.revealed = "true";
      }
    }, { threshold: .06 });
    const scan = () => {
      shell.querySelectorAll<HTMLElement>(".segmented").forEach(group=>{if(!selections.has(group)){selections.add(group);selectionResize.observe(group);}});positionSelections();
      shell.querySelectorAll(`${panels},.route-portal,.route-ticket,.booking-column-track>span,.coverage-meter,.formula-art>*`).forEach(element => {
        if (seen.has(element)) return;
        seen.add(element);
        (element as HTMLElement).dataset.motionDelay = String((sequence++ % 4) * 55);
        observer.observe(element);
        if(element.matches(".route-explorer,.route-portal,.route-ticket,.method-hero,.historical-panel,.quality-grid>section"))visibility.observe(element);
      });
    };
    scan();
    const mutations = new MutationObserver(records => {
      // ECharts updates SVG nodes during its animation; only scan new HTML sections.
      if (records.some(record => [...record.addedNodes].some(node => node instanceof HTMLElement))) scan();
      if(records.some(record=>record.type==="attributes"))positionSelections();
    });
    mutations.observe(shell, { childList: true, subtree: true,attributes:true,attributeFilter:["class","aria-pressed"] });
    let alive=true;document.fonts.ready.then(()=>{if(alive)positionSelections();});
    const expand = (event: Event) => {
      const details = event.target;
      if (!(details instanceof HTMLDetailsElement) || !details.open || !isMotionEnabled()) return;
      for (const child of [...details.children].filter(child => child.tagName !== "SUMMARY")) {
        animate(child as HTMLElement, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "translateY(0)" }], 0, 300);
        (child as HTMLElement).dataset.motionEntrance="true";
      }
    };
    shell.addEventListener("toggle", expand, true);
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      for (const animation of animations) {
        const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
        if (target instanceof Element && target.contains(event.target)) { animation.cancel();animations.delete(animation); }
      }
    };
    shell.addEventListener("focusin", focus);
    let hovered: HTMLElement | null = null, pointerFrame = 0, px = 0, py = 0;
    const resetSurface = () => {
      hovered?.style.removeProperty("--tilt-x");hovered?.style.removeProperty("--tilt-y");hovered?.style.removeProperty("--pointer-x");hovered?.style.removeProperty("--pointer-y");hovered=null;
    };
    const pointer = (event: PointerEvent) => {
      if(event.pointerType==="touch" || !(event.target instanceof Element))return;
      const card=event.target.closest<HTMLElement>(".route-portal,.booking-column,.method-step,.signal-panel,.insight-panel,.quality-grid>section,.method-hero");
      if(card!==hovered){resetSurface();hovered=card;}
      if(!card)return;
      px=event.clientX;py=event.clientY;
      if(!pointerFrame)pointerFrame=requestAnimationFrame(()=>{
        pointerFrame=0;if(!hovered)return;
        const bounds=hovered.getBoundingClientRect(),x=(px-bounds.left)/bounds.width,y=(py-bounds.top)/bounds.height;
        hovered.style.setProperty("--tilt-x",`${(y-.5)*-7}deg`);hovered.style.setProperty("--tilt-y",`${(x-.5)*9}deg`);
        hovered.style.setProperty("--pointer-x",`${x*100}%`);hovered.style.setProperty("--pointer-y",`${y*100}%`);
      });
    };
    shell.addEventListener("pointermove",pointer,{passive:true});shell.addEventListener("pointerleave",resetSurface);
    return () => { alive=false;selectionResize.disconnect();selections.forEach(group=>{delete group.dataset.selectionReady;for(const token of ["--selection-x","--selection-width","--selection-y","--selection-height"])group.style.removeProperty(token);});observer.disconnect();visibility.disconnect(); mutations.disconnect();shell.removeEventListener("pointermove",pointer);shell.removeEventListener("pointerleave",resetSurface);cancelAnimationFrame(pointerFrame);resetSurface(); shell.removeEventListener("toggle", expand, true);shell.removeEventListener("focusin",focus);animations.forEach(animation => animation.cancel()); };
  }, [enabled, view, root]);
}

export function NavigationIndicator({ view }: { view: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const ink = ref.current, nav = ink?.parentElement;
    if (!ink || !nav) return;
    let alive = true;
    const position = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!alive || !active || !active.offsetWidth) return;
      ink.style.transform = `translate3d(${active.offsetLeft}px,0,0) scaleX(${active.offsetWidth})`; ink.style.opacity = "1";
    };
    position();
    const observer = new ResizeObserver(position); observer.observe(nav);
    document.fonts.ready.then(position);
    return () => { alive = false; observer.disconnect(); };
  }, [view]);
  return <span ref={ref} className="navigation-ink" aria-hidden="true"/>;
}

export function useRowMotion(root: RefObject<HTMLTableSectionElement | null>, key: unknown, animate = true) {
  const enabled = useMotionEnabled() && animate;
  const positions = useRef(new Map<Element, DOMRect>());
  useLayoutEffect(() => {
    const next = new Map<Element, DOMRect>(), animations: Animation[] = [];
    root.current?.querySelectorAll("tr").forEach((row, index) => {
      const bounds = row.getBoundingClientRect(), previous = positions.current.get(row); next.set(row, bounds);
      if (!enabled) return;
      const dy = previous ? previous.top - bounds.top : 12;
      if (Math.abs(dy) < 1) return;
      animations.push(row.animate([{ transform: `translate3d(0,${dy}px,0)`, opacity: previous ? 1 : 0 }, { transform: "translate3d(0,0,0)", opacity: 1 }], { duration: previous ? 420 : 500, delay: previous ? 0 : Math.min(index, 5) * 35, easing: MOTION_EASE, fill: "backwards" }));
    });
    positions.current = next;
    const body = root.current;
    const focus = (event: FocusEvent) => {
      for (const animation of animations) {
        const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
        if (target instanceof Element && event.target instanceof Element && target.contains(event.target)) animation.cancel();
      }
    };
    body?.addEventListener("focusin",focus);
    return () => { body?.removeEventListener("focusin",focus);animations.forEach(animation => animation.cancel()); };
  }, [root, key, enabled]);
}
