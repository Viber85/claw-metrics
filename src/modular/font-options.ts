export const fontOptions=[
 {data:'barlow',label:'Barlow Semi Condensed'},
 {data:'anybody',label:'Anybody Condensed'},
 {data:'georama',label:'Georama Condensed'},
 {data:'archivo',label:'Archivo Condensed'},
 {data:'tomorrow',label:'Tomorrow'},
 {data:'victormono',label:'Victor Mono'},
 {data:'quantico',label:'Quantico'},
 {data:'baijamjuree',label:'Bai Jamjuree'},
 {data:'sciencegothic',label:'Science Gothic'},
 {data:'chakrapetch',label:'Chakra Petch'},
 {data:'kanit',label:'Kanit'},
 {data:'redhatdisplay',label:'Red Hat Display'},
 {data:'atkinsonhyperlegiblenext',label:'Atkinson Hyperlegible Next'},
 {data:'urbanist',label:'Urbanist'},
] as const;
export type FontFamily=typeof fontOptions[number]['data'];
export const fontChoices=fontOptions.map(o=>({...o}));
export const fontFamily=(x:unknown):FontFamily=>fontOptions.some(o=>o.data===x)?x as FontFamily:'barlow';
export const fontItalicLabel=(family:FontFamily)=>family==='sciencegothic'?'Slant (−10°)':'Italic';
export const fontWeightNames=(family:FontFamily)=>family==='quantico'?['Regular','Regular','Bold','Bold']:['Light','Regular','Semibold','Bold'];
