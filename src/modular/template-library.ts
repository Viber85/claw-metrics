import {callable} from '@decky/api';
import {validate,type Layout} from './model';
import type {BuilderAppearance} from './Builder';

export type TemplateOrientation='horizontal'|'vertical';
export type LocalTemplate={id:string;name:string;layout:Layout;appearance:Partial<BuilderAppearance>};
export type TemplateLibrary=Record<TemplateOrientation,LocalTemplate[]>&{errors:string[]};
export const emptyTemplateLibrary=():TemplateLibrary=>({horizontal:[],vertical:[],errors:[]});
const list=callable<[],unknown>('list_overlay_templates');

// The backend validates every file with the portable design reader. Verify the
// envelope and the actual modular layout again before mounting the live HUD.
export async function scanTemplates():Promise<TemplateLibrary>{
 const value=await list();
 if(!value||typeof value!=='object')throw new Error('No templates returned');
 const payload=value as Record<string,unknown>,result=emptyTemplateLibrary();
 if(!Array.isArray(payload.horizontal)||!Array.isArray(payload.vertical))throw new Error('Invalid template list');
 result.errors=Array.isArray(payload.errors)?payload.errors.filter((e):e is string=>typeof e==='string').map(e=>e.slice(0,200)):[];
 for(const orientation of ['horizontal','vertical'] as const){
  const seen=new Set<string>();
  for(const entry of payload[orientation] as unknown[]){
   if(!entry||typeof entry!=='object'){result.errors.push('Invalid template entry');continue;}
   const item=entry as Record<string,unknown>;
   try{
    if(typeof item.id!=='string'||!item.id||seen.has(item.id)||typeof item.name!=='string'||!item.name||
       !item.appearance||typeof item.appearance!=='object'||Array.isArray(item.appearance))throw new Error('Invalid template');
    const template={id:'local:'+item.id,name:item.name.slice(0,100),layout:validate(item.layout),appearance:item.appearance as Partial<BuilderAppearance>};
    seen.add(item.id);result[orientation].push(template);
   }catch{result.errors.push((typeof item.name==='string'?item.name.slice(0,100)+': ':'')+'Invalid template');}
  }
 }
 return result;
}
