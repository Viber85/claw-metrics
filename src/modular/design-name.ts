import type { Layout } from './model';
export const anchorName = (anchor: string) =>
  anchor.charAt(0).toUpperCase() + anchor.slice(1).replace('-', ' ');
export function designName({ root }: Layout) {
  if (root.name && root.name !== 'Overlay') return root.name;
  if (root.free) return 'Free layout';
  if (!root.children.length) return 'Blank overlay';
  if (root.axis === 'row') return 'Horizontal';
  const names = root.children.map((n) => n.name).join('/');
  if (names === 'FPS/CPU/GPU/RAM/Battery') return 'Compact vertical';
  if (names === 'FPS/System & graphics') return 'Two rows';
  if (names === 'Performance/Readings') return 'Graph focus';
  return 'Vertical';
}
