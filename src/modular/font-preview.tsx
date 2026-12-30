import React from 'react';
import {fontChoices} from './font-options';
import {previewFontCSS} from './preview-fonts';
import {extraFontCSS} from './selected-font-assets.generated';

// Steam may render a context menu in another document. Register the regular
// face in the actual option's document, not only inside the Studio.
function FontSpecimen({data,label,italic=false}:{data:string;label:string;italic?:boolean}) {
 const face=italic&&data!=='barlow'?'italic':'normal';
 const family=data==='barlow'?'ClawPreviewBarlow':'ClawFont-'+data+'-'+face;
 const css=data==='barlow'?previewFontCSS:extraFontCSS[data]?.[face]??'';
 const regular=(css.match(/@font-face\{[^}]+\}/g)??[]).filter(rule=>/font-weight:\s*400(?:;|})/.test(rule)).join('');
 const attach=(element:HTMLSpanElement|null)=>{
  if(!element||!regular)return;
  const doc=element.ownerDocument,id='claw-specimen-'+data+'-'+face;
  if(doc.getElementById(id))return;
  const style=doc.createElement('style');style.id=id;style.textContent=regular;
  doc.head.appendChild(style);
 };
 return <span ref={attach} data-font-specimen={data} style={{fontFamily:family+', sans-serif',fontWeight:400,fontSize:24,lineHeight:1.3,display:"inline-block"}}>{label}</span>;
}
export function fontPreviewChoices(inherit=false,italic=false) {
 const choices=fontChoices.map(({data,label})=>({data:String(data),label:<FontSpecimen data={data} label={label} italic={italic}/>}));
 return inherit?[{data:'inherit',label:<span>Use global font</span>},...choices]:choices;
}
