/** A transient picture of the real workspace, shared with the opening film. */
let frame: { image: HTMLCanvasElement; source: HTMLCanvasElement; rect: DOMRect } | null = null;
export function captureHandoff(source: HTMLCanvasElement) {
  if (!frame || frame.source !== source) {
    releaseHandoff();
    frame = { image: document.createElement("canvas"), source, rect: source.getBoundingClientRect() };
  }
  const rect = source.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width)), height = Math.max(1, Math.round(rect.height));
  if (frame.image.width !== width || frame.image.height !== height) { frame.image.width = width; frame.image.height = height; }
  const context=frame.image.getContext("2d");
  if(context){
    context.globalCompositeOperation="source-over";context.clearRect(0,0,width,height);context.drawImage(source,0,0,width,height);
    // Feather the film projection so its edges do not read as a rectangular screen.
    const feather=Math.min(48,width/8,height/8);
    for(const horizontal of [true,false]){
      const extent=horizontal?width:height,gradient=context.createLinearGradient(0,0,horizontal?width:0,horizontal?0:height);
      gradient.addColorStop(0,"#0000");gradient.addColorStop(feather/extent,"#000");gradient.addColorStop(1-feather/extent,"#000");gradient.addColorStop(1,"#0000");
      context.globalCompositeOperation="destination-in";context.fillStyle=gradient;context.fillRect(0,0,width,height);
    }
    context.globalCompositeOperation="source-over";
  }
  frame.rect = rect;
}
export function getHandoff() { return frame; }
export function releaseHandoff(source?: HTMLCanvasElement) {
  if (!frame || (source && frame.source !== source)) return;
  frame.image.width = frame.image.height = 1; frame = null;
}
