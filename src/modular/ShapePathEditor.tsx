import {useEffect,useRef,useState} from 'react';
import {DialogButton,Focusable,GamepadButton} from '@decky/ui';
import {FiArrowLeft,FiCheck,FiPlus,FiTrash2,FiMove,FiEdit2,FiGrid,FiCrosshair,FiRotateCcw} from 'react-icons/fi';
import {CompactNumber,CompactToggle,CompactSelect} from './CompactControls';
import {bendSegment,corner,deleteNode,insertNode,MAX_PATH_NODES,moveNode,nearestSegment,normalized,pathData,roundedPathData,shapeCornerRadius,primitiveNodes,setHandle,setNodeMode,snapPoint,shapeDefault,type Point,type PathNode,type ShapeSpec} from './custom-shapes';
import type {Node} from './model';
import {themeCSS} from '../ui-theme';
import {studioCSS} from './studio-css';
import {scene} from './scene';

type Mode='draw'|'move'|'add'|'delete'|'bend';
type Doc={nodes:PathNode[];closed:boolean};
type Drag={base:Doc;index:number;side?:'incoming'|'outgoing';bend?:{index:number;t:number};draw?:boolean;pointer:number;start:Point};
const initial=(node:Node,creating:boolean):Doc=>({nodes:creating?[]:primitiveNodes(node.shape??shapeDefault(),node.width,node.height),closed:creating?false:node.shape?.closed??true});
const same=(a:Doc,b:Doc)=>JSON.stringify(a)===JSON.stringify(b);
export function ShapePathEditor({node,creating,snap:initialSnap,grid:initialGrid,topSafeInset,onCancel,onSave}:{node:Node;creating:boolean;snap:boolean;grid:boolean;topSafeInset:number;onCancel:()=>void;onSave:(shape:ShapeSpec)=>void}){
 const [doc,setDoc]=useState<Doc>(()=>initial(node,creating)),docRef=useRef(doc);
 const [mode,setMode]=useState<Mode>(creating?'draw':'move'),[selected,select]=useState(0),[cursor,setCursor]=useState<Point>({x:500,y:500});
 const [snap,setSnap]=useState(initialSnap),[grid,setGrid]=useState(initialGrid),[spacing,setSpacing]=useState(8),[nextMode,setNextMode]=useState<'corner'|'smooth'>('corner');
 const [past,setPast]=useState<Doc[]>([]),[future,setFuture]=useState<Doc[]>([]);
 const svg=useRef<SVGSVGElement>(null),stage=useRef<HTMLDivElement>(null),drag=useRef<Drag|null>(null);
 const [stageSize,setStageSize]=useState({width:480,height:240});
 const [ratio,setRatio]=useState(1);
 useEffect(()=>{const el=stage.current;if(!el)return;const read=()=>{const width=Math.max(1,el.clientWidth),height=Math.max(1,el.clientHeight);setStageSize({width,height})};read();const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(read);observer?.observe(el);return ()=>observer?.disconnect()},[]);
 const fittedRatio=Math.max(.08,Math.min(12,node.width/node.height));
 const fittedWidth=Math.min(640,stageSize.width,stageSize.height*fittedRatio),fittedHeight=fittedWidth/fittedRatio;
 useEffect(()=>setRatio(fittedWidth/Math.max(1,fittedHeight)),[fittedWidth,fittedHeight]);
 const set=(next:Doc)=>{docRef.current=next;setDoc(next)};
 const commit=(next:Doc,base=docRef.current)=>{if(same(next,base))return;setPast(old=>[...old.slice(-39),base]);setFuture([]);set(next)};
 const undo=()=>{if(!past.length)return;setFuture(old=>[docRef.current,...old]);set(past[past.length-1]);setPast(old=>old.slice(0,-1));select(i=>Math.min(i,past[past.length-1].nodes.length-1))};
 const redo=()=>{if(!future.length)return;setPast(old=>[...old,docRef.current]);set(future[0]);select(i=>Math.min(i,future[0].nodes.length-1));setFuture(old=>old.slice(1))};
 const precise=(p:Point)=>snapPoint(p,node.width,node.height,spacing,snap);
 const pointer=(e:{clientX:number;clientY:number}):Point=>{const r=svg.current!.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*1000,y:(e.clientY-r.top)/r.height*1000}};
 const chosen=doc.nodes[selected];
 const valid=doc.nodes.length>=(doc.closed?3:2);
 const save=()=>{if(!valid||drag.current)return;onSave({...node.shape??shapeDefault(),kind:'path',closed:doc.closed,nodes:doc.nodes,...(node.shape?.kind==='rounded'?{cornerRadius:0}:{})})};
 const closePath=(closed:boolean)=>{if(closed&&doc.nodes.length<3)return;commit({...docRef.current,closed});if(mode==='draw')setMode('move')};
 const hit=(p:Point)=>{
  const rect=svg.current!.getBoundingClientRect(),nearest=(q:Point)=>Math.hypot((q.x-p.x)*rect.width/1000,(q.y-p.y)*rect.height/1000);
  if(chosen&&mode==='move'){for(const side of ['incoming','outgoing'] as const)if(chosen[side]&&nearest(chosen[side]!)<=15)return {index:selected,side}}
  let index=-1,dist=20;docRef.current.nodes.forEach((n,i)=>{const d=nearest(n);if(d<dist){index=i;dist=d}});return {index,side:undefined};
 };
 const action=(p:Point,pointerId?:number)=>{
  const base=docRef.current,found=hit(p),nearest=nearestSegment(base.nodes,p,base.closed,ratio);
  const target=precise(p);
  if(mode==='draw'){
   if(base.nodes.length>=3&&found.index===0){closePath(true);return}
   if(base.nodes.length>=MAX_PATH_NODES)return;
   const newNode=corner(target.x,target.y);
   const next={...base,nodes:[...base.nodes,{...newNode,mode:nextMode}]};
   select(base.nodes.length);
   if(pointerId!==undefined){drag.current={base,index:base.nodes.length,draw:true,pointer:pointerId,start:target};set(next)}
   else {commit(next);if(nextMode==='smooth')commit({...next,nodes:setNodeMode(next.nodes,base.nodes.length,'smooth',false)})}
   return;
  }
  if(mode==='delete'&&found.index>=0){const next=deleteNode(base.nodes,found.index,base.closed);commit({...base,nodes:next});select(Math.min(found.index,next.length-1));return}
  if(mode==='add'&&nearest.index>=0&&nearest.distance<75){const nodes=insertNode(base.nodes,nearest.index,nearest.t,base.closed);commit({...base,nodes});select(nearest.index+1);setMode('move');return}
  if(mode==='bend'&&nearest.index>=0&&nearest.distance<75){if(pointerId===undefined){commit({...base,nodes:bendSegment(base.nodes,nearest.index,target,base.closed,Math.max(.05,Math.min(.95,nearest.t)))});return}drag.current={base,index:-1,pointer:pointerId,start:target,bend:{index:nearest.index,t:Math.max(.05,Math.min(.95,nearest.t))}};return}
  if(found.index>=0&&mode==='move'){select(found.index);setCursor({x:base.nodes[found.index].x,y:base.nodes[found.index].y});if(pointerId!==undefined)drag.current={base,index:found.index,side:found.side,pointer:pointerId,start:target}}
 };
 const down=(e:React.PointerEvent<SVGSVGElement>)=>{if(e.button!==0||drag.current)return;e.preventDefault();e.stopPropagation();try{e.currentTarget.setPointerCapture?.(e.pointerId)}catch{}const p=pointer(e);setCursor(precise(p));action(p,e.pointerId)};
 const moving=(e:React.PointerEvent<SVGSVGElement>)=>{
  const raw=pointer(e),p=precise(raw);setCursor(p);
  const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
  if(d.draw){
   const distance=Math.hypot(p.x-d.start.x,p.y-d.start.y);
   const nodes=[...d.base.nodes,corner(d.start.x,d.start.y)];
   if(distance>5){nodes[d.index].mode='symmetric';set({...d.base,nodes:setHandle(nodes,d.index,'outgoing',p)})}
   else set({...d.base,nodes:nodes.map((n,i)=>i===d.index?{...n,mode:nextMode}:n)});
  }else if(d.bend){set({...d.base,nodes:bendSegment(d.base.nodes,d.bend.index,p,d.base.closed,d.bend.t)})}
  else if(d.side){set({...d.base,nodes:setHandle(d.base.nodes,d.index,d.side,{x:snap?Math.round(raw.x*node.width/1000/spacing)*spacing*1000/node.width:raw.x,y:snap?Math.round(raw.y*node.height/1000/spacing)*spacing*1000/node.height:raw.y})})}
  else set({...d.base,nodes:moveNode(d.base.nodes,d.index,p)});
 };
 const end=(e:React.PointerEvent<SVGSVGElement>,cancel=false)=>{const d=drag.current;if(!d||d.pointer!==e.pointerId)return;drag.current=null;if(cancel)set(d.base);else commit(docRef.current,d.base)};
 const moveSelected=(p:Point)=>{if(!chosen)return;commit({...docRef.current,nodes:moveNode(docRef.current.nodes,selected,p)});setCursor(p)};
 const moveCursor=(dx:number,dy:number)=>{
  const step=snap?spacing:1,base=mode==='move'&&chosen?chosen:cursor;
  const next=precise({x:base.x+dx*step*1000/node.width,y:base.y+dy*step*1000/node.height});
  if(mode==='move'&&chosen)moveSelected(next);else setCursor(next);
 };
 const selectAdjacent=(delta:number)=>{if(!doc.nodes.length)return;const i=(selected+delta+doc.nodes.length)%doc.nodes.length;select(i);setCursor(doc.nodes[i])};
 const remove=()=>{if(chosen){const nodes=deleteNode(doc.nodes,selected,doc.closed);commit({...doc,nodes});select(Math.max(0,Math.min(selected,nodes.length-1)))}};
 const straight=()=>{if(!chosen)return;const j=(selected+1)%doc.nodes.length;if(!doc.closed&&j===0)return;const nodes=structuredClone(doc.nodes);delete nodes[selected].outgoing;delete nodes[j].incoming;nodes[selected].mode=nodes[j].mode='corner';commit({...doc,nodes})};
 const xy=mode==='draw'||mode==='add'?cursor:chosen??cursor;
 const editXY=(axis:'x'|'y',v:number)=>{const p={...xy,[axis]:v*1000/(axis==='x'?node.width:node.height)};if(mode==='move'&&chosen)moveSelected(normalized(p));else setCursor(normalized(p))};
 const dims={x:Math.max(1,node.width),y:Math.max(1,node.height)};
 const modeButtons: [Mode,string,React.ReactNode][]=[['move','Move node',<FiMove/>],['add','Add node',<FiPlus/>],['delete','Delete node',<FiTrash2/>],['bend','Bend segment',<FiEdit2/>]];
 if(creating&&!doc.closed)modeButtons.unshift(['draw','Pen',<FiEdit2/>]);
 const path=pathData(doc.nodes,doc.closed),shape=node.shape??shapeDefault();
 const paintedPath=roundedPathData(doc.nodes,doc.closed,node.width,node.height,shape.kind==='rounded'?0:shapeCornerRadius(shape));
 const nodeR=fittedWidth/1000,rx=Math.max(6,7/Math.max(.01,nodeR)),ry=rx*ratio;
 const handle=(p:Point,i:string,active=false)=> <ellipse key={i} cx={p.x} cy={p.y} rx={rx} ry={ry} fill={active?'var(--focus)':'var(--raised)'} stroke="var(--ink)" strokeWidth="1.7" vectorEffect="non-scaling-stroke" pointerEvents="none"/>;
 const sx=spacing*1000/node.width,sy=spacing*1000/node.height;
 const radians=shape.angle*Math.PI/180,dx=Math.cos(radians)/2,dy=Math.sin(radians)/2;
 return <Focusable className="cm-studio cm-path-editor" flow-children="column" style={{paddingTop:topSafeInset}} onCancelButton={e=>{e.preventDefault();e.stopPropagation();onCancel()}}>
  <style>{themeCSS}</style><style>{studioCSS}</style>
  <div className="cm-top"><DialogButton onClick={onCancel} aria-label="Cancel path"><FiArrowLeft/></DialogButton><strong>{creating?'Pen Tool':'Edit nodes'}</strong><span className="cm-title">{node.name}</span><span className="cm-fill"/><small>Advanced renderer</small></div>
  <div className="cm-main">
   <Focusable className="cm-sidebar" flow-children="column"><div className="cm-fixed-head"><div className="cm-section-head"><strong>{creating?'Draw path':'Edit path'}</strong><small>{doc.nodes.length}/{MAX_PATH_NODES} nodes</small></div></div>
    <div className="cm-scroll"><div className="cm-fields">
     <Focusable className="cm-path-tools" flow-children="row">{modeButtons.map(([id,label,icon])=><DialogButton key={id} aria-pressed={mode===id} onClick={()=>setMode(id)} disabled={id==='add'&&doc.nodes.length<2||id==='delete'&&doc.nodes.length<=(doc.closed?3:2)||id==='bend'&&doc.nodes.length<2}>{icon}{label}</DialogButton>)}</Focusable>
     {mode==='draw'?<CompactSelect label="Next node" value={nextMode} options={['corner','smooth'].map(data=>({data,label:data[0].toUpperCase()+data.slice(1)}))} onChange={v=>setNextMode(v as typeof nextMode)}/>:chosen&&<CompactSelect label="Node type" value={chosen.mode} options={['corner','smooth','symmetric'].map(data=>({data,label:data[0].toUpperCase()+data.slice(1)}))} onChange={v=>commit({...doc,nodes:setNodeMode(doc.nodes,selected,v as PathNode['mode'],doc.closed)})}/>}
     <CompactNumber label={mode==='draw'||mode==='add'?'Cursor X (px)':'Node X (px)'} value={Math.round(xy.x*dims.x/1000)} min={0} max={dims.x} onChange={v=>editXY('x',v)}/>
     <CompactNumber label={mode==='draw'||mode==='add'?'Cursor Y (px)':'Node Y (px)'} value={Math.round(xy.y*dims.y/1000)} min={0} max={dims.y} onChange={v=>editXY('y',v)}/>
     <CompactToggle label="Closed path" checked={doc.closed} disabled={doc.nodes.length<3} onChange={closePath}/>
     {chosen&&mode!=='draw'&&<><Focusable className="claw-builder-tools" flow-children="row"><DialogButton onClick={()=>selectAdjacent(-1)}>Previous node</DialogButton><DialogButton onClick={()=>selectAdjacent(1)}>Next node</DialogButton></Focusable><DialogButton onClick={straight} disabled={!doc.closed&&selected===doc.nodes.length-1}>Straighten following segment</DialogButton></>}
     <CompactToggle label="Snap to grid" checked={snap} onChange={setSnap}/><CompactNumber label="Grid spacing (px)" value={spacing} min={1} max={128} onChange={setSpacing}/><CompactToggle label="Show grid" checked={grid} onChange={setGrid}/>
     <small>{mode==='draw'?'Tap to add a corner. Drag to add Bézier handles. Tap the first node to close.':mode==='add'?'Tap an edge to insert a node without changing its curve.':mode==='delete'?'Tap a node to delete it. Adjacent nodes reconnect.':mode==='bend'?'Drag a segment to bend it into a curve.':'Drag a node or its Bézier handles. Use the controls for precise coordinates.'}</small>
    </div></div>
    <Focusable className="cm-panel-actions" flow-children="row"><DialogButton onClick={undo} disabled={!past.length}><FiRotateCcw/>Undo</DialogButton><DialogButton onClick={redo} disabled={!future.length}>Redo</DialogButton></Focusable>
   </Focusable>
   <div className="cm-right"><div className="cm-preview-head"><strong>Path preview</strong><small>{node.width} × {node.height} px</small><span className="cm-fill"/><DialogButton aria-pressed={grid} onClick={()=>setGrid(v=>!v)}><FiGrid/>Grid</DialogButton><DialogButton aria-pressed={snap} onClick={()=>setSnap(v=>!v)}><FiCrosshair/>Snap</DialogButton></div>
    <Focusable className="cm-path-canvas" flow-children="column" style={{backgroundImage:'linear-gradient(color-mix(in srgb,var(--bg) 82%,transparent),color-mix(in srgb,var(--bg) 82%,transparent)),url('+scene+')'}} tabIndex={0} aria-label="Path canvas"
     onGamepadDirection={e=>{const b=e.detail.button,dx=b===GamepadButton.DIR_LEFT?-1:b===GamepadButton.DIR_RIGHT?1:0,dy=b===GamepadButton.DIR_UP?-1:b===GamepadButton.DIR_DOWN?1:0;if(dx||dy){e.preventDefault();e.stopPropagation();moveCursor(dx,dy)}}}
     onOKButton={e=>{e.preventDefault();e.stopPropagation();action(cursor)}}
     onSecondaryButton={e=>{e.preventDefault();e.stopPropagation();remove()}}
     onOptionsButton={e=>{e.preventDefault();e.stopPropagation();save()}}
     onKeyDown={e=>{const directions:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(directions[e.key]){e.preventDefault();e.stopPropagation();moveCursor(...directions[e.key])}else if(e.key==='Enter'||e.key===' '){e.preventDefault();action(cursor)}else if(e.key==='Delete')remove()}}>
      <div ref={stage} className="cm-path-stage"><div className="cm-path-drawing" style={{width:fittedWidth,height:fittedHeight}}>
       <svg ref={svg} viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Editable Bézier path" onPointerDown={down} onPointerMove={moving} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}>
        <defs><pattern id="cm-path-grid" width={sx} height={sy} patternUnits="userSpaceOnUse"><path d={`M ${sx} 0 H 0 V ${sy}`} fill="none" stroke="#ffffff30" strokeWidth="1" vectorEffect="non-scaling-stroke"/></pattern><linearGradient id="cm-path-fill" x1={.5-dx} y1={.5-dy} x2={.5+dx} y2={.5+dy}><stop offset="0" stopColor={node.color||"#5e6ad2"}/><stop offset="1" stopColor={shape.endColor}/></linearGradient></defs>
        <path d={paintedPath} fill={doc.closed&&shape.fill!=='none'?(shape.fill==='gradient'?'url(#cm-path-fill)':node.color||'#5e6ad2'):'none'} fillOpacity={node.opacity/100} stroke="var(--focus)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap={shape.lineCap??'round'}/>
        {path!==paintedPath&&<path d={path} fill="none" stroke="var(--focus)" strokeOpacity=".65" strokeDasharray="5 5" strokeWidth="1" vectorEffect="non-scaling-stroke" pointerEvents="none"/>}
        {grid&&<rect width="1000" height="1000" fill="url(#cm-path-grid)"/>}
        {mode==='draw'&&doc.nodes.length>0&&<path d={`M ${doc.nodes[doc.nodes.length-1]!.x} ${doc.nodes[doc.nodes.length-1]!.y} L ${cursor.x} ${cursor.y}`} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" fill="none"/>}
        {chosen&&mode!=='draw'&&['incoming','outgoing'].map(side=>{const p=chosen[side as 'incoming'|'outgoing'];return p?<g key={side}><line x1={chosen.x} y1={chosen.y} x2={p.x} y2={p.y} stroke="var(--focus)" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>{handle(p,side,true)}</g>:null})}
        {doc.nodes.map((n,i)=>n.mode==='corner'?<rect key={i} x={n.x-rx} y={n.y-ry} width={rx*2} height={ry*2} rx="2" fill={i===selected?'var(--focus)':'var(--raised)'} stroke="var(--ink)" strokeWidth="1.7" vectorEffect="non-scaling-stroke" pointerEvents="none"/>:handle(n,String(i),i===selected))}
        <g pointerEvents="none">{snap&&grid&&<g stroke="var(--focus)" strokeWidth="1" opacity=".7"><line x1={cursor.x} x2={cursor.x} y1={0} y2={1000} strokeDasharray="5 5" vectorEffect="non-scaling-stroke"/><line x1={0} x2={1000} y1={cursor.y} y2={cursor.y} strokeDasharray="5 5" vectorEffect="non-scaling-stroke"/></g>}<line x1={cursor.x-24} x2={cursor.x+24} y1={cursor.y} y2={cursor.y} stroke="#fff" vectorEffect="non-scaling-stroke"/><line x1={cursor.x} x2={cursor.x} y1={cursor.y-24} y2={cursor.y+24} stroke="#fff" vectorEffect="non-scaling-stroke"/></g>
       </svg>
      </div></div>
    </Focusable>
    <div className="cm-preview-foot"><small>{snap?'Snap · '+spacing+' px':'Free positioning'} · {doc.nodes.length} nodes</small><span className="cm-fill"/><small>{Math.round(cursor.x*node.width/1000)}, {Math.round(cursor.y*node.height/1000)} px</small></div>
   </div>
  </div>
  <Focusable className="cm-footer" flow-children="row"><small>A · {mode==='draw'?'Place node':'Select / action'} &nbsp; D-pad · Move &nbsp; X · Delete &nbsp; Y · Done</small><span className="cm-fill"/><DialogButton onClick={onCancel}>Cancel</DialogButton><DialogButton className="cm-apply" disabled={!valid} onClick={save}><FiCheck/>{creating?'Create shape':'Done editing'}</DialogButton></Focusable>
 </Focusable>;
}
