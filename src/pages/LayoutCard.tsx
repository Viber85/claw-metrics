import {FiArrowUp,FiMove} from "react-icons/fi";
import {ButtonItem,DialogButton,Focusable,Field,PanelSectionRow} from "@decky/ui";
import * as Core from "../controller";
import {LayoutSliderField} from "../components/LayoutSliderField";

const {hudPositions,AccordionCard}=Core;

export function PositionCard({vm}:{vm:Core.ClawController}){
 const s=vm.settings, live=s.modular_enabled&&s.modular_layout;
 const loc=live||{anchor:s.hud_position,x:s.offset_x,y:s.offset_y};
 const label=loc.anchor.replace('-',' ');
 return <AccordionCard id="layout" title="Position" subtitle={label.charAt(0).toUpperCase()+label.slice(1)+' · '+loc.x+', '+loc.y} icon={<FiMove />}
   open={vm.openSection==="layout"} onToggle={()=>vm.toggleSection("layout")}>
    <PositionControls vm={vm}/>
 </AccordionCard>
}
function PositionControls({vm}:{vm:Core.ClawController}){
 const {settings,ready,update,updateSlider,info}=vm;
  // The editable document is the single source of truth for its screen position.
  // Read the latest controller snapshot so rapid X/Y changes cannot overwrite each other.
  const editable = settings.modular_enabled && settings.modular_layout;
  const moveEditable = (patch:{anchor?:Core.HudPosition;x?:number;y?:number}, slider=false) => {
    const current=vm.current.current;
    if(!current.modular_enabled||!current.modular_layout)return;
    const doc=current.modular_layout;
    const next={...doc,...patch};
    if(patch.anchor && patch.anchor!==doc.anchor){
      next.y=patch.anchor.startsWith("center-")?(doc.anchor.startsWith("center-")?doc.y:0):Math.max(0,doc.y);
    }
    (slider?updateSlider:update)({modular_layout:next});
  };
 return <>
        <PanelSectionRow><Field label="HUD position"
          description={editable?"Move the whole editable overlay without changing its design. Changes also appear in the editor.":"Choose a screen-edge anchor, including the vertical center of the left or right edge."}/></PanelSectionRow>
        {/* Steam's navigation tree must match the visual 3×3 anchor grid: column
            movement between horizontal rows, row movement within each.
            A single flow-children="row" prevents D-pad up/down navigation. */}
        <Focusable flow-children="column" style={{display:"flex",flexDirection:"column",
          gap:5,padding:"0 4px 12px",maxWidth:"100%",boxSizing:"border-box"}}>
          {(["top","center","bottom"] as const).map((edge)=>
            <Focusable key={edge} flow-children="row" style={{display:"grid",
              gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5,
              width:"100%",minWidth:0,maxWidth:"100%",boxSizing:"border-box"}}>
              {hudPositions.filter((anchor)=>anchor.id.startsWith(edge)).map((anchor)=>{
                const selected=editable?editable.anchor===anchor.id:settings.hud_position===anchor.id;
                return <DialogButton key={anchor.id} className="claw-hud-anchor" data-anchor-position={anchor.id}
                  aria-label={anchor.label} aria-pressed={selected}
                  disabled={!ready || (editable?!info?.layout_spacing_supported:((anchor.id.startsWith("center-") && !info?.layout_spacing_supported) || (settings.hud_orientation==="horizontal" && anchor.id.endsWith("center") && !info?.layout_spacing_supported)))}
                  onClick={()=>editable?moveEditable({anchor:anchor.id}):update({hud_position:anchor.id,center_horizontal:anchor.id.endsWith("center")})}
                  style={{gridColumn:anchor.column,margin:0,padding:"4px 2px",minWidth:0,minHeight:54,
                    border:selected?"2px solid #31cefa":"1px solid #43607a",
                    borderRadius:8,background:selected?"#0b4c70":"#162b40",
                    color:selected?"#f6fcff":"#bfd5e7",outline:"none",boxShadow:"none"}}>
                  <span style={{display:"flex",flexDirection:"column",alignItems:"center",
                    justifyContent:"center",gap:2,lineHeight:1.1,width:"100%"}}>
                    <FiArrowUp aria-hidden="true" size={19} style={{transform:'rotate('+Math.atan2(anchor.column-2,2-anchor.row)+'rad)'}}/>
                    <span style={{fontSize:11.5,fontWeight:selected?700:500,
                      textAlign:"center"}}>{anchor.label}</span>
                  </span>
                </DialogButton>;
              })}
            </Focusable>
          )}
        </Focusable>
        {editable ? <>
        <PanelSectionRow><div className="claw-layout-slider"><LayoutSliderField label="X offset (px)"
          value={editable.x} min={0} max={2000} step={1} showValue disabled={!ready || !info?.layout_spacing_supported}
          onChange={x=>moveEditable({x},true)}/></div></PanelSectionRow>
        <PanelSectionRow><div className="claw-layout-slider"><LayoutSliderField label="Y offset (px)"
          value={editable.y} min={editable.anchor.startsWith("center-")?-2000:0} max={2000} step={1} showValue
          disabled={!ready || !info?.layout_spacing_supported} onChange={y=>moveEditable({y},true)}/></div></PanelSectionRow>
        <PanelSectionRow><ButtonItem disabled={!ready || !info?.layout_spacing_supported} layout="below"
          onClick={()=>moveEditable({x:0,y:0})}>Reset X / Y offsets</ButtonItem></PanelSectionRow>
        </> : <>
        <PanelSectionRow><div className="claw-layout-slider"><LayoutSliderField label="X offset (px)"
          value={settings.offset_x} min={-1920} max={1920} step={1} showValue
          disabled={!ready || settings.hud_position.endsWith("center")}
          onChange={(value:number)=>updateSlider({offset_x:value})}/></div></PanelSectionRow>
        <PanelSectionRow><div className="claw-layout-slider"><LayoutSliderField label="Y offset (px)" value={settings.offset_y}
           min={-1200} max={1200} step={1} showValue disabled={!ready}
           onChange={value=>updateSlider({offset_y:value})}/></div></PanelSectionRow>
        <PanelSectionRow><ButtonItem disabled={!ready} layout="below"
           onClick={()=>update({offset_x:0,offset_y:0})}>Reset X / Y offsets</ButtonItem></PanelSectionRow>

        </>}
 </>
}

// Compatibility alias for existing callers; both expose only Free overlay positioning.
export const LayoutCard=PositionCard;
