import test from 'node:test';
import assert from 'node:assert/strict';
import {movePlayer,isFree,findFreePoint,CAMERA_MODES,SPAWN} from '../src/navigation.js';
test('camera-relative motion changes direction with yaw without diagonal speed bonus',()=>{
 const a=movePlayer(SPAWN,{x:0,z:-1},0,.05,[]);assert.ok(a.z<SPAWN.z);assert.equal(a.x,0);
 const b=movePlayer(SPAWN,{x:0,z:-1},Math.PI/2,.05,[]);assert.ok(b.x<0);assert.ok(Math.abs(b.z-SPAWN.z)<.0001);
 const d=movePlayer(SPAWN,{x:1,z:-1},0,.05,[]);assert.ok(Math.abs(Math.hypot(d.x,d.z-SPAWN.z)-.125)<.0001);
});
test('collision blocks penetration and room bounds survive repeated movement',()=>{
 const obstacle=[{x:0,z:0,w:1,d:1}];let p={x:0,z:1.1};for(let i=0;i<300;i++)p=movePlayer(p,{x:0,z:-1},0,.05,obstacle);assert.ok(p.z>=1);
 p={x:0,z:0};for(let i=0;i<300;i++)p=movePlayer(p,{x:1,z:1},0,.05,[]);assert.ok(isFree(p.x,p.z,[]));assert.ok(p.x<8.75&&p.z<6.15);
});
test('safe placement finds free space and valid modes remain explicit',()=>{
 const obstacle=[{x:0,z:0,w:1,d:1}];const p=findFreePoint({x:0,z:0},obstacle);assert.ok(isFree(p.x,p.z,obstacle));assert.deepEqual(CAMERA_MODES,['bird','first','third']);
});
