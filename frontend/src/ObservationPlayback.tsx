import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { dateLabel, number } from "./lib";
import { useMotionEnabled } from "./motion";
import type { DashboardData } from "./types";

type Props = { points: DashboardData["trend"]; selectedDate: string | null; onSelect: (date: string | null) => void; latestDate: string | null };
export default function ObservationPlayback({ points, selectedDate, onSelect, latestDate }: Props) {
  const [playing,setPlaying]=useState(false),[visible,setVisible]=useState(true);
  const element=useRef<HTMLDivElement>(null), motion=useMotionEnabled();
  const position=selectedDate?points.findIndex(p=>p.date===selectedDate):points.length-1;
  const index=Math.max(0,position), point=points[index];
  useEffect(()=>{setPlaying(false);},[points]);
  useEffect(()=>{
    const target=element.current;if(!target)return;
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting));observer.observe(target);
    const hide=()=>{if(document.hidden)setPlaying(false);};document.addEventListener("visibilitychange",hide);
    return()=>{observer.disconnect();document.removeEventListener("visibilitychange",hide);};
  },[]);
  useEffect(()=>{
    if(!motion||!visible)setPlaying(false);
    if(!playing||!motion||!visible||document.hidden)return;
    if(index>=points.length-1){setPlaying(false);return;}
    const timer=setTimeout(()=>onSelect(points[index+1].date),1600);return()=>clearTimeout(timer);
  },[playing,motion,visible,index,points,onSelect]);
  if(!point)return null;
  const select=(value:number)=>{setPlaying(false);onSelect(points[value].date);};
  return <div className="observation-playback" ref={element} data-observation-date={point.date}>
    <div className="playback-heading"><span className="eyebrow">OBSERVATION REPLAY</span><span>{selectedDate?"Selected observation":"Latest observation"}</span></div>
    <div className="playback-controls">
      <button className="icon-button" disabled={points.length<2||!motion} aria-label={playing?"Pause observation playback":"Play observation playback"} onClick={()=>{if(!playing&&index>=points.length-1)onSelect(points[0].date);setPlaying(!playing);}}><Icon name={playing?"pause":"play"} size={16}/></button>
      <div className="playback-track"><label htmlFor="observation-date">Observation date <time dateTime={point.date}>{dateLabel(point.date)}</time></label><input id="observation-date" type="range" min="0" max={Math.max(0,points.length-1)} step="1" value={index} disabled={points.length<2} onChange={e=>select(Number(e.target.value))} aria-valuetext={`${dateLabel(point.date)}, index ${number(point.index)}, ${point.coverage} of ${point.total_routes} routes matched`}/><div className="playback-endpoints"><span>{dateLabel(points[0].date)}</span><span>{dateLabel(points[points.length-1].date)}</span></div></div>
      <div className="playback-reading"><strong>{number(point.index)}</strong><span>{point.coverage}/{point.total_routes} matched routes</span></div>
      <button className="text-button" disabled={!selectedDate} onClick={()=>{setPlaying(false);onSelect(null);}}>Return to latest<Icon name="arrow" size={14}/></button>
    </div>
    <p>{points.length===1?"One dated observation is available. More collections will extend this timeline.":"Replay steps through collected index points; dates without observations remain gaps."} {selectedDate&&<>Route fares remain the latest snapshot, dated {dateLabel(latestDate)}.</>}</p>
  </div>;
}
