import type {Layout,Node} from './model';
// Fixed practical numeric envelopes are used in free layouts only. Structured
// layouts can adapt their flow naturally and keep the tight legacy typography.
export const freeReadingSamples:Record<string,string>={
 'fps.value':'84','fps.ms':'11.9 ms','fps.average':'AVG 81','fps.low1':'1% LOW 62','fps.game':'GAME 42','fps.generated':'FG 42','fps.output':'OUT 84',
 'cpu.load':'36%','cpu.temp':'54°C','cpu.clock':'3500 MHz','cpu.power':'8.6 W',
 'gpu.load':'72%','gpu.temp':'52°C','gpu.clock':'1750 MHz','gpu.power':'12.4 W','gpu.junction':'68°C','gpu.fan':'2800 RPM','gpu.voltage':'850 mV',
 'ram.value':'12.6 GiB','ram.game':'GAME 3.2 GiB','ram.swap':'SWAP 0.4 GiB','vram.value':'7.4 GiB','vram.temp':'58°C','vram.clock':'900 MHz',
 'battery.value':'79%','battery.time':'02:15','battery.power':'DRAW 27 W','tdp.value':'28 W','tdp.reading':'28 W','time.value':'22:15'
};
export const freeReadingSlots:Record<string,string>={
 'fps.value':'888','fps.ms':'88.8 ms','fps.average':'AVG 888','fps.low1':'1% LOW 888','fps.game':'GAME 888','fps.generated':'FG 888','fps.output':'OUT 888',
 'cpu.load':'888%','cpu.temp':'888°C','cpu.clock':'8888 MHz','cpu.power':'88.8 W',
 'gpu.load':'888%','gpu.temp':'888°C','gpu.clock':'8888 MHz','gpu.power':'88.8 W','gpu.junction':'888°C','gpu.fan':'8888 RPM','gpu.voltage':'8888 mV',
 'ram.value':'88.8 GiB','ram.game':'GAME 88.8 GiB','ram.swap':'SWAP 88.8 GiB','vram.value':'88.8 GiB','vram.temp':'888°C','vram.clock':'8888 MHz',
 'battery.value':'888%','battery.time':'88:88','battery.power':'DRAW 88 W','tdp.value':'88 W','tdp.reading':'88 W','time.value':'88:88'
};
export function readingEnvelope(token:string,value:string,sample=false){
 let reference=(sample?freeReadingSamples:freeReadingSlots)[token];
 if(!reference)return value;
 if(reference.endsWith('°C')&&value.includes('°F'))reference=reference.replace('°C','°F');
 if(token==='gpu.fan'&&value.includes('% FAN'))reference=(sample?'72':'888')+'% FAN';
 if(token==='battery.power'){
  const label=value.match(/^([^\d-]+?)(?:\s*[-\d]|$)/)?.[1]?.trim();
  if(label&&label!=='--')reference=reference.replace('DRAW',label);
 }
 return reference;
}
export type FreeSize={width:number;height:number};
type Child={id:string;freeX?:number;freeY?:number;visible:boolean};
/** Preserve user-authored overlap. Only move a sibling if a predecessor was
 * previously separate in the same row, its reserved box grew into the sibling,
 * and the current boxes genuinely collide. Existing/new intentional overlap
 * is not sanitized. Propagate actual shifts to later neighbours. */
export function adaptiveFreeX(children:readonly Child[],baseline:Record<string,FreeSize>,current:Record<string,FreeSize>){
 const out:Record<string,number>={};const eps=1.1;
 const order=children.filter(n=>n.visible&&baseline[n.id]&&current[n.id]).slice().sort((a,b)=>(a.freeX??0)-(b.freeX??0));
 for(let j=0;j<order.length;j++){
  const n=order[j],x=n.freeX??0,y=n.freeY??0,old=baseline[n.id],now=current[n.id];let next=x;
  for(let i=0;i<j;i++){
   const p=order[i],px=p.freeX??0,py=p.freeY??0,prior=baseline[p.id],live=current[p.id];
   if(px>=x||px+prior.width>x+eps||py>=y+old.height-.25||y>=py+prior.height-.25)continue;
   if(py>=y+now.height-.25||y>=py+live.height-.25)continue;
   const right=(out[p.id]??px)+live.width;
   if(right>next+.05)next=Math.max(next,right+Math.max(0,Math.min(4,x-px-prior.width)));
  }
  out[n.id]=next;
 }
 return out;
}

/** Measure the existing browser layout and calculate only non-destructive sibling shifts. */
export function measureAdaptiveFree(el:HTMLElement,layout:Layout):Record<string,number>{
    const ruler=el.querySelector<HTMLElement>('[data-reserve-ruler]');
    const inheritedZoom=(ruler?.getBoundingClientRect().width??100)/100;
    if(!inheritedZoom)return {};
    const baseline:Record<string,FreeSize>={},now:Record<string,FreeSize>={};
    const sizes=(selector:string,attribute:string,out:Record<string,FreeSize>)=>{
     for(const node of Array.from(el.querySelectorAll<HTMLElement>(selector))){
      const id=node.getAttribute(attribute);if(!id)continue;
      const rect=node.getBoundingClientRect();out[id]={width:rect.width/inheritedZoom,height:rect.height/inheritedZoom};
     }
    };
    sizes('[data-baseline-id]','data-baseline-id',baseline);sizes('[data-node-id]','data-node-id',now);
    if(!baseline[layout.root.id]||!now[layout.root.id])return {};
    const adjusted:Record<string,number>={};
    // Rebuild group extents from measured leaf boxes bottom-up, so all
    // nested corrections propagate to adjacent groups in one layout pass.
    function resolve(n:Node):FreeSize{
      if(!n.visible)return {width:0,height:0};
      if(n.kind==='metric')return now[n.id]??{width:0,height:0};
      const visible=n.children.filter(c=>c.visible);
      for(const child of visible)now[child.id]=resolve(child);
      let w=0,h=0;
      if(n.free){
       const own=adaptiveFreeX(visible,baseline,now);
       for(const child of visible){const r=now[child.id],x=own[child.id]??child.freeX??0,y=child.freeY??0;
        if(Math.abs(x-(child.freeX??0))>.01)adjusted[child.id]=x;
        w=Math.max(w,x+r.width);h=Math.max(h,y+r.height);
       }
      }else if(n.axis==='row'){
       w=visible.reduce((sum,c)=>sum+now[c.id].width,0)+Math.max(0,visible.length-1)*n.gap;h=Math.max(0,...visible.map(c=>now[c.id].height));
      }else{
       h=visible.reduce((sum,c)=>sum+now[c.id].height,0)+Math.max(0,visible.length-1)*n.gap;w=Math.max(0,...visible.map(c=>now[c.id].width));
      }
      const p=n.id===layout.root.id?layout:n;
      return {width:w+(p.paddingLeft??p.paddingX??0)+(p.paddingRight??p.paddingX??0),height:h+(p.paddingTop??p.paddingY??0)+(p.paddingBottom??p.paddingY??0)};
    }
    resolve(layout.root);
    return adjusted;
}
