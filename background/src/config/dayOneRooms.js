// The Blender shell and the game's collision map both read these dimensions in metres.
import { layout } from './layout.js';

const salesBounds = { ...layout.room, maxZ: 14 };
const salesWalls = layout.walls.map(wall => {
  if (wall.id === 'south') return { ...wall, id: 'reception-entrance', kind: 'glass',
    from: [7, 10], to: [14, 10], openings: [{ type: 'door', from: 9.4, to: 11.6 }] };
  if (wall.id === 'west' || wall.id === 'east') return { ...wall, to: [wall.to[0], 14] };
  return wall;
});
salesWalls.push({ id: 'south-windows', kind: 'exterior', from: [-14,14], to: [14,14],
  openings: [{ type: 'window', from: -13.3, to: 13.3 }] });

export const salesRoom = { room: salesBounds, walls: salesWalls, floorZones: [
  ...layout.floorZones, { id: 'client-lounge', material: 'timber', minX:-14, maxX:14, minZ:10, maxZ:14 },
] };

const studioBounds = { minX:-9.25, maxX:14.25, minZ:-6.75, maxZ:6.75, height:3.6, wallThickness:.18 };
export const studioRoom = { room: studioBounds, walls:[
  { id:'courtyard', kind:'exterior', from:[-9.25,-6.75], to:[14.25,-6.75], openings:[{type:'window',from:-9.05,to:14.05}] },
  { id:'west', kind:'exterior', from:[-9.25,-6.75], to:[-9.25,6.75] },
  { id:'east', kind:'exterior', from:[14.25,-6.75], to:[14.25,6.75], openings:[{type:'window',from:-5.95,to:5.95}] },
  { id:'south', kind:'exterior', from:[-9.25,6.75], to:[14.25,6.75] },
  { id:'meeting-glass', kind:'glass', from:[-1.9,-6.4], to:[-1.9,-2.00] },
], floorZones:[
  { id:'timber',material:'timber',...studioBounds },
  { id:'manager',material:'meetingCarpet',minX:-8.4,maxX:-2,minZ:-5.9,maxZ:-1.5 },
  { id:'research',material:'carpet',minX:-8.4,maxX:-2.6,minZ:1,maxZ:5 },
  { id:'collaboration',material:'meetingCarpet',minX:2.4,maxX:7.6,minZ:1,maxZ:5 },
  { id:'review',material:'carpet',minX:9.1,maxX:13.1,minZ:-4.4,maxZ:3.6 },
] };

// [asset name, x, y, z, yaw in degrees, optional uniform scale].
export const salesDressing = [
  ['sofa',-6,0,12.95,180],['armchair',-8.25,0,11.9,75],['armchair',-3.85,0,11.85,-70],
  ['coffee-table',-6,.0,11.75,0],['mug',-6.25,.472,11.83,35],['documents',-5.8,.472,11.68,-13],
  ['plant-fine',-11.3,0,12.86,10,1.15],['plant-broad',3.6,0,13.05,80],
  ['cabinet',.1,0,13.53,180],['reading-lamp',-.29,1.10,13.49,180],
  ['espresso',-7.6,.991,9.55,180],['mug',-7.20,.991,9.42,40],['mug',-7.03,.991,9.45,0],
];
export const studioDressing = [
  ['sofa',-6,.038,3.6,180],['coffee-table',-5.8,.038,2.1,0],['documents',-5.8,.51,2.1,12],
  ['pantry-counter',-8.50,.0,-.15,90,.84],['espresso',-8.49,.831,-.45,90],['mug',-8.4,.831,.13,-35],
  ['planning-board',5,0,-5.6,0],['plant-broad',-8,0,-5.7,0],['plant-fine',-8.1,0,5.5,16],
  ['plant-broad',8.2,0,-5.5,30],['plant-fine',8.2,0,5.2,-57],['plant-fine',2.3,0,-5.7,0],
  ['sofa',11.1,.012,-3.45,0],['armchair',12.85,.012,-1.35,-75],['coffee-table',11.1,.012,-2.06,0],
  ['cabinet',13.87,0,2.5,-90],['reading-lamp',13.86,1.10,2.6,-90],['plant-broad',13.55,0,5.9,25],
  ['monitor',13.82,1.11,1.97,-90,.76],['mug',10.85,.482,-1.93,12],['handbook',11.29,.482,-2.13,10],
  ['water-cooler',10.1,0,5.95,180],['printer',11.0,0,5.95,180],
];
/** @type {Record<string, number[]>} */
export const interiorFootprints = {
  sofa:[2.28,.84], armchair:[.9,.84], 'coffee-table':[1.36,.68], cabinet:[1.54,.52],
  'plant-broad':[.44,.44], 'plant-fine':[.44,.44], 'pantry-counter':[3.03,.74],
  'planning-board':[3.38,.49], 'water-cooler':[.37,.38], printer:[.70,.59],
};
