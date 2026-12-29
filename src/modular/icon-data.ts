// SPDX-License-Identifier: GPL-3.0-only
import geometry from './metric-icons.json';
export const metricIcons=geometry;
export type IconToken=keyof typeof geometry;
export const isIcon=(token:string):token is IconToken=>Object.prototype.hasOwnProperty.call(geometry,token);
export const iconCatalog=Object.fromEntries(Object.entries(geometry).map(([key,v])=>[key,v.label+' icon']));
