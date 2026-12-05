import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {stations,assetFiles} from '../src/layout.js';
test('selected supplied assets have existing runtime files and original provenance',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../../public/models/workplace/manifest.json',import.meta.url),'utf8'));
 for(const a of assetFiles){assert.ok(manifest[a.id]);assert.equal(manifest[a.id].source,'3d_assets/'+a.source);assert.ok(existsSync(new URL('../../public/'+manifest[a.id].file,import.meta.url)));assert.ok(existsSync(new URL('../../../'+manifest[a.id].source,import.meta.url)));}
});
test('hotspot contract has five stable unique IDs and valid office coordinates',()=>{assert.deepEqual(stations.map(s=>s.id),['manager','research','analytics','roadmap','launch']);for(const s of stations){assert.ok(Math.abs(s.x)<9&&Math.abs(s.z)<6.5);assert.ok(s.description);}});
