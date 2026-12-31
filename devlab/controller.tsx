export type GraphStyle='line'|'area'|'bars'|'dual'|'smooth'|'dual_layer';
export const graphStyleChoices=['line','area','bars','dual','smooth','dual_layer'].map(id=>({id,label:id.replaceAll('_',' ')}));
export {OpaqueColorPicker} from '../src/components/OpaqueColorPicker';
