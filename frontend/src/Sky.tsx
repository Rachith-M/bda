import { useEffect, useRef } from "react";
import type { World } from "./world/World";
import { useMotionEnabled } from "./motion";
import type { DashboardData } from "./types";
import type { IndexPoint } from "./world/shapes";

type Props = { view: string; data: DashboardData | null; history: IndexPoint[]; month: string | null; entered: boolean; onWorld: (world: World | null) => void; onSettled: () => void };

/** Mounts the one GPU scene. Every page stays usable on a plain painted sky if this fails. */
export default function Sky({ view, data, history, month, entered, onWorld, onSettled }: Props) {
  const host = useRef<HTMLDivElement>(null), world = useRef<World | null>(null);
  const motion = useMotionEnabled();
  const now = useRef({ view, data, history, entered, motion, onWorld, onSettled }); now.current = { view, data, history, entered, motion, onWorld, onSettled };
  useEffect(() => {
    let alive = true;
    const root = document.documentElement;
    const fail = () => { if (!alive) return; world.current?.dispose(); world.current = null; root.dataset.gl = "off"; now.current.onWorld(null); now.current.onSettled(); };
    import("./world/World").then(module => {
      if (!alive || !host.current) return;
      const created = new module.World(host.current); world.current = created;
      created.onLost = fail; created.setMoving(now.current.motion); created.setView(now.current.view, true);
      if (now.current.data) created.setData(now.current.data);
      if (now.current.history.length) created.setHistory(now.current.history);
      if (now.current.entered) created.enter();
      root.dataset.gl = "on"; now.current.onWorld(created); now.current.onSettled();
    }).catch(fail);
    return () => { alive = false; world.current?.dispose(); world.current = null; };
  }, []);
  useEffect(() => { world.current?.setView(view); }, [view]);
  useEffect(() => { if (data) world.current?.setData(data); }, [data]);
  useEffect(() => { if (history.length) world.current?.setHistory(history); }, [history]);
  useEffect(() => { world.current?.setMonth(month); }, [month]);
  useEffect(() => { if (entered) world.current?.enter(); }, [entered]);
  useEffect(() => { world.current?.setMoving(motion); }, [motion]);
  return <div className="sky" data-view={view} ref={host} aria-hidden="true"/>;
}
