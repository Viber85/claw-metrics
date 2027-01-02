// SPDX-License-Identifier: GPL-3.0-only
// One catalog drives both the current picker and grouping. New readings remain
// discoverable even if a future token has not been assigned a category.
import {catalog,isIcon,isIndicator} from './model';
import {isCustom} from './custom-shapes';

export const readingCategories=[
 ['fps','FPS & frametime'],
 ['framegen','Frame generation'],
 ['cpu','CPU'],
 ['gpu','GPU'],
 ['memory','RAM & VRAM'],
 ['battery','Battery'],
 ['tdp','TDP'],
 ['other','Other'],
] as const;
export type ReadingCategory=typeof readingCategories[number][0];
export type ReadingChoice={token:string;label:string};
export type ReadingGroup={id:ReadingCategory;label:string;readings:ReadingChoice[]};
export function readingCategory(token:string):ReadingCategory{
 if(['fps.game','fps.generated','fps.output','graph.framegen'].includes(token))return 'framegen';
 if(token==='graph'||token.startsWith('fps.'))return 'fps';
 if(token.startsWith('cpu.'))return 'cpu';
 if(token.startsWith('gpu.'))return 'gpu';
 if(token.startsWith('ram.')||token.startsWith('vram.'))return 'memory';
 if(token.startsWith('battery.'))return 'battery';
 if(token.startsWith('tdp.'))return 'tdp';
 return 'other';
}
export function readingGroups(query=''):ReadingGroup[]{
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const groups:ReadingGroup[]=readingCategories.map(([id,label])=>({id,label,readings:[]}));
 for(const [token,label] of Object.entries(catalog)){
  if(isIcon(token)||isIndicator(token)||token.startsWith('indicator.')||isCustom(token))continue;
  const group=groups.find(g=>g.id===readingCategory(token))!;
  const haystack=(label+' '+token+' '+group.label).toLowerCase();
  if(words.every(word=>haystack.includes(word)))group.readings.push({token,label});
 }
 return groups;
}
