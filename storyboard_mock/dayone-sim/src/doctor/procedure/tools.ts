export type ToolId =
  | 'sponge'
  | 'marker'
  | 'syringe'
  | 'scalpel'
  | 'forceps'
  | 'needleHolder'
  | 'gauze';

/** Order = keyboard shortcut (1..7) and tray order. */
export const TOOL_ORDER: ToolId[] = [
  'sponge',
  'marker',
  'syringe',
  'scalpel',
  'forceps',
  'needleHolder',
  'gauze',
];

export const TOOL_LABEL: Record<ToolId, { en: string; zh: string }> = {
  sponge: { en: 'Iodine sponge', zh: '消毒棉' },
  marker: { en: 'Skin marker', zh: '记号笔' },
  syringe: { en: 'Syringe', zh: '注射器' },
  scalpel: { en: 'Scalpel', zh: '手术刀' },
  forceps: { en: 'Forceps', zh: '镊子' },
  needleHolder: { en: 'Needle holder', zh: '持针器' },
  gauze: { en: 'Gauze', zh: '纱布' },
};
