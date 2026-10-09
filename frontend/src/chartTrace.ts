import { isMotionEnabled, MOTION_EVENT } from "./motion";

/** Reveal the already plotted SVG stroke; never interpolate research values or fill gaps. */
export function traceMeasuredSeries(host: HTMLElement, color: string, enabled: boolean) {
  if (!enabled) return () => {};
  const animations = new Set<Animation>();
  let visible = false, drawn = false;
  const settle = () => { animations.forEach(animation => animation.cancel()); animations.clear(); };
  const draw = () => {
    if (!visible || drawn || !isMotionEnabled()) return;
    const paths = [...host.querySelectorAll<SVGPathElement>("svg path")]
      .filter(path => path.getAttribute("stroke")?.toLowerCase() === color.toLowerCase() && path.getAttribute("fill") === "none");
    if (!paths.length) return;
    drawn = true; host.dataset.trace = "drawing";
    paths.forEach(path => {
      const length = path.getTotalLength(); if (length < 2) return;
      const animation = path.animate([
        {strokeDasharray: `${length} ${length}`, strokeDashoffset: String(length)},
        {strokeDasharray: `${length} ${length}`, strokeDashoffset: "0"},
      ], {duration: 850, easing: "cubic-bezier(.22,1,.36,1)"});
      animations.add(animation);
      animation.onfinish = () => { animations.delete(animation); if (!animations.size) host.dataset.trace = "settled"; };
    });
  };
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) draw(); else { settle(); host.dataset.trace = "settled"; }
  }, {threshold: .15}); observer.observe(host);
  const mutations = new MutationObserver(draw); mutations.observe(host, {childList: true, subtree: true});
  const preference = () => { if (!isMotionEnabled()) settle(); };
  const hide = () => { if (document.hidden) settle(); };
  const focus = () => { settle(); host.dataset.trace = "settled"; };
  // Inspection must immediately expose the complete measured line.
  host.addEventListener("pointerdown", focus); host.addEventListener("focusin", focus);
  window.addEventListener(MOTION_EVENT, preference); document.addEventListener("visibilitychange", hide);
  draw();
  return () => {
    settle(); observer.disconnect(); mutations.disconnect();
    host.removeEventListener("pointerdown", focus); host.removeEventListener("focusin", focus);
    window.removeEventListener(MOTION_EVENT, preference); document.removeEventListener("visibilitychange", hide);
    delete host.dataset.trace;
  };
}
