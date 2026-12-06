import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { characterIds, checkPublicFile, readBinaryModel, releaseCharacters } from '../scripts/verify-build.mjs';
import { checkCharacterModel } from '../src/scene/characterModels.ts';

test('all six released character pairs contain real models, humanoid bones and the authored motion clips', async t => {
  // Node has no image decoder. Geometry, skeletons and animation tracks use the game's real loader.
  const originals = ['self', 'createImageBitmap'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  t.after(() => { for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  } });
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for (const id of characterIds) {
    const base = releaseCharacters;
    const vrm = readBinaryModel(await readFile(new URL(id + '.vrm', base)), id + '.vrm');
    assert.ok(vrm.skins?.length && vrm.extensions.VRMC_vrm.humanoid.humanBones.hips, id + ' needs a VRM humanoid.');
    const bytes = await readFile(new URL(id + '.glb', base));
    readBinaryModel(bytes, id + '.glb');
    const model = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    const check = checkCharacterModel(model.scene, model.animations, 'player');
    assert.deepEqual(check.problems, [], id + ': ' + check.problems.join(', '));
    assert.equal(check.clips.idle.name, 'Idle_Stand');
    assert.equal(check.clips.sit.name, 'Idle_Sit');
    const clips = new Set(model.animations.filter(clip => clip.duration > 0 && clip.tracks.length).map(clip => clip.name));
    assert.ok(clips.size >= 21, id + ' must retain its authored office and phone gestures.');
    for (const clip of ['Idle_Stand', 'Walk', 'Carry_Laptop', 'Plug_HDMI', 'Talk_Gesture']) assert.ok(clips.has(clip), id + ' lacks ' + clip);
  }
});

test('the release check rejects pointer text and incomplete model files', async () => {
  assert.throws(() => readBinaryModel(Buffer.from('version https://git-lfs.github.com/spec/v1'), 'pointer.glb'), /not a binary model/);
  const model = await readFile(new URL('sales.glb', releaseCharacters));
  assert.throws(() => readBinaryModel(model.subarray(0, 60), 'partial.glb'), /invalid binary length/);
});

test('the release check rejects private values in arbitrary assets without printing the value', () => {
  const canary = Buffer.from('synthetic-private-value');
  assert.throws(() => checkPublicFile('output.wasm', Buffer.concat([Buffer.of(0), canary]), [canary]),
    { message: 'Release credential check failed for output.wasm.' });
  assert.throws(() => checkPublicFile('.env.local', Buffer.from('empty'), []), /credential check failed/);
});
