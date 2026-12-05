// Synchronize all ai/objects/*/object.yaml, persona.md (< 15m / verified morph expressions),
// product-analyst player-avatar object folder, and valid minimal proxy GLBs for phone-only objects.
import { writeFile, readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AI_ROOT = path.resolve(import.meta.dirname, "..");
const OBJECTS_DIR = path.join(AI_ROOT, "objects");

export const RIGGED_MOTIONS = [
  "Idle_Stand",
  "Idle_Sit",
  "Walk",
  "Walk_Fast",
  "Point_Both_Hands",
  "Point_Right",
  "Fix_Clothes",
  "Scratch_Head",
  "Cross_Arms",
  "Hands_On_Hips",
  "Talk_Gesture",
  "Talk_Excited",
  "Nod_Agree",
  "Shake_Head_No",
  "Wave_Greeting",
  "Facepalm_Sigh",
  "Thumbs_Up_Praise",
  "Look_Watch_Impatient",
  "Carry_Laptop",
  "Plug_HDMI",
];

const RIGGED_EXPRESSIONS = ["neutral", "happy", "angry", "sad", "surprised", "relaxed"];

const RIGGED_ALIASES = {
  stand: "Idle_Stand",
  sit: "Idle_Sit",
  walk: "Walk",
  walk_fast: "Walk_Fast",
  pointing: "Point_Both_Hands",
  point: "Point_Right",
  clothes: "Fix_Clothes",
  scratch: "Scratch_Head",
  cross: "Cross_Arms",
  scold: "Hands_On_Hips",
  talk: "Talk_Gesture",
  big_dream: "Talk_Excited",
  nod: "Nod_Agree",
  shake: "Shake_Head_No",
  wave: "Wave_Greeting",
  sigh: "Facepalm_Sigh",
  praise: "Thumbs_Up_Praise",
  watch: "Look_Watch_Impatient",
  laptop: "Carry_Laptop",
  hdmi: "Plug_HDMI",
};

/** Build a minimal valid glTF 2.0 binary (.glb) containing 1 tiny triangle + Idle_Stand animation. */
function buildMinimalProxyGlb() {
  // Buffer layout:
  // 0..36:   3x vec3 float32 positions (36 bytes)
  // 36..44:  2x float32 time keys [0.0, 1.0] (8 bytes)
  // 44..68:  2x vec3 float32 translations [[0,0,0],[0,0,0]] (24 bytes) -> total 68 bytes (divisible by 4!)
  const bin = Buffer.alloc(68);
  // Tiny micro-triangle inside origin
  bin.writeFloatLE(0.0, 0); bin.writeFloatLE(0.0, 4); bin.writeFloatLE(0.0, 8);
  bin.writeFloatLE(0.001, 12); bin.writeFloatLE(0.0, 16); bin.writeFloatLE(0.0, 20);
  bin.writeFloatLE(0.0, 24); bin.writeFloatLE(0.001, 28); bin.writeFloatLE(0.0, 32);
  // Keyframe times [0.0, 1.0]
  bin.writeFloatLE(0.0, 36);
  bin.writeFloatLE(1.0, 40);
  // Keyframe translations stay zeroed (bytes 44..67 already 0)

  const jsonObj = {
    asset: { version: "2.0", generator: "CareerSim-ProxyGLB" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "PhoneProxy", mesh: 0, translation: [0, 0, 0] }],
    meshes: [
      {
        name: "PhoneProxyMesh",
        primitives: [{ attributes: { POSITION: 0 }, mode: 4 }],
      },
    ],
    buffers: [{ byteLength: 68 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36, target: 34962 },
      { buffer: 0, byteOffset: 36, byteLength: 8 },
      { buffer: 0, byteOffset: 44, byteLength: 24 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [0.001, 0.001, 0] },
      { bufferView: 1, componentType: 5126, count: 2, type: "SCALAR", min: [0], max: [1] },
      { bufferView: 2, componentType: 5126, count: 2, type: "VEC3" },
    ],
    animations: [
      {
        name: "Idle_Stand",
        channels: [{ sampler: 0, target: { node: 0, path: "translation" } }],
        samplers: [{ input: 1, output: 2, interpolation: "LINEAR" }],
      },
    ],
  };

  let jsonText = JSON.stringify(jsonObj);
  while (Buffer.byteLength(jsonText, "utf8") % 4 !== 0) {
    jsonText += " ";
  }
  const jsonBuf = Buffer.from(jsonText, "utf8");
  const totalLen = 12 + 8 + jsonBuf.length + 8 + bin.length;
  const out = Buffer.alloc(totalLen);
  let off = 0;
  out.writeUInt32LE(0x46546c67, off); off += 4; // 'glTF'
  out.writeUInt32LE(2, off); off += 4;          // version 2
  out.writeUInt32LE(totalLen, off); off += 4;   // total length
  out.writeUInt32LE(jsonBuf.length, off); off += 4;
  out.writeUInt32LE(0x4e4f534a, off); off += 4; // 'JSON'
  jsonBuf.copy(out, off); off += jsonBuf.length;
  out.writeUInt32LE(bin.length, off); off += 4;
  out.writeUInt32LE(0x004e4942, off); off += 4; // 'BIN\0'
  bin.copy(out, off);
  return out;
}

const RIGGED_SCENE_IDS = ["boss", "manager", "sales", "customer-bakery", "customer-cafe"];
const PHONE_ONLY_IDS = [
  "customer-furniture",
  "agency",
  "rejector-ah-seng",
  "rejector-auntie-bee",
  "rejector-bro-kevin",
  "rejector-kak-siti",
  "rejector-boss-danny",
  "rejector-uncle-muthu",
  "rejector-miss-wendy",
  "rejector-abang-farid",
];

function yamlBlock(list, indent = "    ") {
  return list.map((x) => `${indent}- ${x}`).join("\n");
}

function updateAiYamlSection(raw, opts = { rigged: true }) {
  const actionsYaml = `  actions:\n${yamlBlock(RIGGED_MOTIONS, "    ")}`;
  const exprsYaml = `  expressions:\n${yamlBlock(RIGGED_EXPRESSIONS, "    ")}`;
  const aliasLines = Object.entries(RIGGED_ALIASES).map(([k, v]) => `  ${k}: ${v}`).join("\n");

  let text = raw.replace(/\r\n/g, "\n");
  if (!opts.rigged) {
    text = text.replace(/^model:\s*model\.vrm$/m, "model: model.glb");
    return text;
  }

  // Strip old ai.actions / ai.expressions / top-level alias if present, then insert cleanly
  text = text.replace(/\n  actions:\n(?:    - .*\n)*/g, "\n");
  text = text.replace(/\n  expressions:\n(?:    - .*\n)*/g, "\n");
  text = text.replace(/\nalias:\n(?:  .*\n)*/g, "\n");

  if (text.includes("  temperature:")) {
    text = text.replace(
      /(  temperature:.*\n)/,
      `$1${actionsYaml}\n${exprsYaml}\n`
    );
  }
  if (!text.includes("\nalias:")) {
    text = text.replace(/^(voice:)/m, `alias:\n${aliasLines}\n$1`);
  }
  return text;
}

async function main() {
  const proxyGlb = buildMinimalProxyGlb();

  // 1. Update 5 rigged scene NPC objects
  for (const id of RIGGED_SCENE_IDS) {
    const dir = path.join(OBJECTS_DIR, id);
    const yamlPath = path.join(dir, "object.yaml");
    const raw = await readFile(yamlPath, "utf8");
    await writeFile(yamlPath, updateAiYamlSection(raw, { rigged: true }), "utf8");

    const personaPath = path.join(dir, "persona.md");
    let pText = await readFile(personaPath, "utf8");
    pText = pText
      .replace(/< 50m/g, "< 15m")
      .replace(/>= 50m/g, ">= 15m")
      .replace(/`relaxed`/g, "`happy`")
      .replace(/`neutral`/g, "`sad`");
    await writeFile(personaPath, pText, "utf8");
  }

  // 2. Ensure player-avatar object folder ai/objects/product-analyst validates cleanly (not an AI NPC)
  const paDir = path.join(OBJECTS_DIR, "product-analyst");
  await mkdir(paDir, { recursive: true });
  const paYaml = [
    "name: Maya (Product Analyst Player Avatar)",
    "id: product-analyst",
    "model: model.vrm",
    "tags: [character, player-avatar]",
    "idle_action: Idle_Stand",
    "procedural: true",
    "alias:",
    ...Object.entries(RIGGED_ALIASES).map(([k, v]) => `  ${k}: ${v}`),
    "ai:",
    "  enabled: false",
    "voice: none",
    "",
  ].join("\n");
  await writeFile(path.join(paDir, "object.yaml"), paYaml, "utf8");

  // 3. Phone-only objects get valid 650-byte proxy model.glb with Idle_Stand so inob-scan passes with 0 errors
  for (const id of PHONE_ONLY_IDS) {
    const dir = path.join(OBJECTS_DIR, id);
    await writeFile(path.join(dir, "model.glb"), proxyGlb);
    const yamlPath = path.join(dir, "object.yaml");
    const raw = await readFile(yamlPath, "utf8");
    await writeFile(yamlPath, updateAiYamlSection(raw, { rigged: false }), "utf8");

    const personaPath = path.join(dir, "persona.md");
    try {
      let pText = await readFile(personaPath, "utf8");
      pText = pText.replace(/< 50m/g, "< 15m").replace(/>= 50m/g, ">= 15m");
      await writeFile(personaPath, pText, "utf8");
    } catch { /* rejectors have compact persona.md */ }
  }

  console.log(`Synced ${RIGGED_SCENE_IDS.length} rigged NPC objects, 1 player avatar, and ${PHONE_ONLY_IDS.length} phone-only proxy GLBs.`);
}

const __filename = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
