import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import Icon from "./Icon";
import { useMotionEnabled, MOTION_EASE } from "./motion";

export default function Dialog({ open, onClose, title, children, className = "" }: { open: boolean; onClose: () => void; title: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const motionEnabled = useMotionEnabled();
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.showModal();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { dialog.close(); document.body.style.overflow = oldOverflow; previous?.focus(); };
  }, [open]);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !motionEnabled || !dialog?.open) return;
    const animations = [dialog.animate([
      { opacity: 0, transform: className.includes("mobile-nav") ? "translateY(32px)" : "translateY(20px) scale(.975)" },
      { opacity: 1, transform: "translateY(0) scale(1)" },
    ], { duration: 420, easing: MOTION_EASE })];
    const study = dialog.querySelector(".ticket-flight .route-study");
    if (study) animations.push(study.animate([{ opacity:0, transform:"translateY(12px) scale(.92)" }, { opacity:1, transform:"translateY(0) scale(1)" }], { duration:600, delay:60, easing:MOTION_EASE, fill:"backwards" }));
    return () => animations.forEach(animation => animation.cancel());
  }, [open, motionEnabled, className]);
  function cycleFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )).filter(control => control.getClientRects().length > 0 && !control.closest('[inert]'));
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  return <dialog ref={ref} className={`dialog ${className}`} aria-label={title} onKeyDown={cycleFocus} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) { const r = event.currentTarget.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose(); } }}>
    <div className="dialog-heading"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><Icon name="close"/></button></div>
    {open && children}
  </dialog>;
}
