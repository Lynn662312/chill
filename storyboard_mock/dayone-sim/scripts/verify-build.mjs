import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';

export const characterIds = ['boss', 'manager', 'sales', 'product-analyst', 'customer-bakery', 'customer-cafe'];
export const releaseCharacters = new URL('../public/characters/', import.meta.url);
const project = fileURLToPath(new URL('../', import.meta.url));
const modelFile = /\.(glb|vrm|vrma)$/i;

export function readBinaryModel(bytes, file) {
  assert.ok(bytes.length >= 28 && bytes.toString('ascii', 0, 4) === 'glTF', file + ' is not a binary model; check Git LFS.');
  assert.equal(bytes.readUInt32LE(4), 2, file + ' has an invalid GLB version.');
  assert.equal(bytes.readUInt32LE(8), bytes.length, file + ' has an invalid binary length.');
  const jsonSize = bytes.readUInt32LE(12);
  const end = 20 + jsonSize;
  assert.ok(jsonSize % 4 === 0 && end + 8 <= bytes.length && bytes.toString('ascii', 16, 20) === 'JSON', file + ' has an invalid JSON chunk.');
  let gltf;
  try { gltf = JSON.parse(bytes.toString('utf8', 20, end)); }
  catch { throw new Error(file + ' has unreadable glTF JSON.'); }
  assert.ok(gltf.asset?.version === '2.0' && bytes.readUInt32LE(end + 4) === 0x004e4942 &&
    bytes.readUInt32LE(end) === bytes.length - end - 8, file + ' has an invalid binary chunk.');
  if (/\.vrm$/i.test(file)) assert.ok(gltf.extensions?.VRMC_vrm || gltf.extensions?.VRM, file + ' lacks a VRM humanoid.');
  if (/\.vrma$/i.test(file)) assert.ok(gltf.extensions?.VRMC_vrm_animation && gltf.animations?.length, file + ' lacks VRM animation data.');
  return gltf;
}

function filesIn(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
    .map(entry => path.relative(dir, path.join(entry.parentPath, entry.name)));
}

function configuredSecrets() {
  const sources = [process.env];
  for (const file of ['.env', '.env.local', '.env.production', '.env.production.local']) {
    const name = path.join(project, file);
    if (fs.existsSync(name)) sources.push(parse(fs.readFileSync(name)));
  }
  const values = new Set();
  for (const source of sources) for (const [name, value] of Object.entries(source)) {
    if (value?.trim() && /^(VITE_)?(GEMINI|GOOGLE|OPENAI|ELEVENLABS)_API_KEY$/i.test(name)) values.add(value.trim());
  }
  return [...values].map(value => Buffer.from(value));
}

export function checkPublicFile(name, bytes, secrets) {
  const credentialShape = /\b(?:AIza[\w-]{35}|sk-(?:proj-|svcacct-)?[\w-]{32,}|sk_[a-f\d]{32,})\b/;
  if (/^\.env(?:\.|$)/i.test(path.basename(name)) || secrets.some(key => bytes.includes(key)) || credentialShape.test(bytes.toString('latin1'))) {
    throw new Error('Release credential check failed for ' + name + '.');
  }
}

function verifyBuild() {
  const dist = path.join(project, 'dist');
  const publicDir = path.join(project, 'public');
  const secrets = configuredSecrets();
  const files = filesIn(dist);
  for (const name of files) checkPublicFile(name, fs.readFileSync(path.join(dist, name)), secrets);
  let models = 0;
  for (const name of files.filter(name => modelFile.test(name))) {
    readBinaryModel(fs.readFileSync(path.join(dist, name)), name);
    models++;
  }
  for (const id of characterIds) for (const ext of ['glb', 'vrm']) {
    const name = id + '.' + ext;
    assert.ok(fs.existsSync(new URL(name, releaseCharacters)), 'Missing character source: ' + name);
  }
  for (const name of filesIn(publicDir).filter(name => modelFile.test(name))) {
    assert.ok(fs.readFileSync(path.join(dist, name)).equals(fs.readFileSync(path.join(publicDir, name))), 'Build differs from source: ' + name);
  }
  const keyboard = 'models/interiors/keyboard.glb';
  const sharedKeyboard = new URL('../../../background/public/' + keyboard, import.meta.url);
  if (fs.existsSync(sharedKeyboard)) {
    assert.ok(fs.readFileSync(sharedKeyboard).equals(fs.readFileSync(path.join(dist, keyboard))), 'Build differs from the shared keyboard.');
  }
  console.log('PASS ' + models + ' binary models, 6 character GLBs and 6 VRMs; verified public model copies and scanned ' + files.length + ' build files for credentials.');
  console.log('Keyboard in production: ' + (fs.existsSync(path.join(dist, keyboard)) ? keyboard : 'no standalone keyboard asset integrated'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) verifyBuild();
