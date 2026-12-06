import { layout } from '../../src/config/layout.js';
import { assets } from '../../src/config/assets.js';
import { assetFiles } from '../../product-manager/src/layout.js';

export const salesPropAssets = {
  salesSamples: { file: 'models/sales/product_samples.glb', source: 'tools/blender/sales_props.py', placeholder: 'documents', collider: false },
  dealBell: { file: 'models/sales/deal_bell.glb', source: 'tools/blender/sales_props.py', placeholder: 'telephone', collider: false, maxMetalness: null, fit: { scale: 1.6 } }, // slightly oversized: it is the goal of the last step
  contractFolder: { file: 'models/sales/contract_folder.glb', source: 'tools/blender/sales_props.py', placeholder: 'documents', collider: false },
  brochureStand: { file: 'models/sales/brochure_stand.glb', source: 'tools/blender/sales_props.py', placeholder: 'documents', collider: false },
};

const supplied = role => 'models/workplace/' + assetFiles.find(asset => asset.role === role).id + '.glb';
const interior = {
  receptionDesk: 'reception', telephone: 'telephone', documents: 'documents', sofa: 'sofa',
  coffeeTable: 'coffee-table', plant: 'plant-broad', planningBoard: 'planning-board', cabinet: 'cabinet',
  pantryCounter: 'pantry-counter', printer: 'printer', waterDispenser: 'water-cooler',
};
export const salesFloorAssets = {
  ...assets, ...salesPropAssets,
  ...Object.fromEntries(Object.entries(interior).map(([id, name]) => [
    id, { ...assets[id], file: 'models/interiors/' + name + '.glb' },
  ])),
  workstation: { file: supplied('desk'), fit: { width: 2.5 }, placeholder: 'workstation',
    collider: { size: [2.5, 1.17] } },
  meetingTable: { file: supplied('conference'), fit: { width: 4.25 }, placeholder: 'meetingTable',
    collider: { size: [4.25, 3.14] } },
};

// The mission supplies the live screen, desk devices and handbook. The conference GLB includes its chairs.
const replaced = new Set(['presentation-screen', 'workstation-1-docs', 'workstation-1-phone', 'meeting-docs', 'team-desk-row']);
function furnishings() {
  const objects = layout.objects.filter(item => item.asset && !replaced.has(item.id) && !item.id.startsWith('meeting-chair-'));
  const desks = objects.filter(item => item.asset === 'workstation');
  const chairs = desks.map(({ id, position: [x, , z] }) => {
    const playerDesk = id === 'workstation-1-desk';
    return {
      id: id + '-chair', asset: 'officeChair',
      position: [x - (playerDesk ? 1.3 : 0.35), 0, z + 1], rotationY: playerDesk ? 140 : 180,
    };
  });
  const teamRow = [0, 2.65, 5.3].flatMap((z, i) => [
    { id: 'team-desk-' + i, asset: 'workstation', position: [-12.2, 0, z], rotationY: 90 },
    { id: 'team-chair-' + i, asset: 'officeChair', position: [-11.1, 0, z], rotationY: -90 },
  ]);
  return [
    ...objects.map(item => {
      if (item.id === 'manager-desk') return { ...item, asset: 'workstation', rotationY: 180 };
      if (item.id === 'manager-phone' || item.id === 'manager-docs') {
        return { ...item, position: [item.position[0], .655, item.position[2]] };
      }
      return item;
    }),
    ...chairs, ...teamRow,
    { id: 'customer-chair', asset: 'officeChair', position: [-5.6, 0, -1.98], rotationY: 0 },
    { id: 'sales-brochures', asset: 'brochureStand', position: [9.25, 1.09, 5.62] },
    { id: 'sales-bell', asset: 'dealBell', position: [-3.2, 1.10, -9.62] },
    { id: 'sales-samples', asset: 'salesSamples', position: [-10.3, 1.05, -6.85] },
    { id: 'sales-contract', asset: 'contractFolder', position: [-9.15, 1.05, -7.05], rotationY: 12 },
  ];
}

export const salesFloorObjects = furnishings();
