import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createObjectRegistry, createHandler } from "../inob/skeleton/packages/inob-proxy/dist/index.js";
import { buildMenu, buildPrompt, finalizeReply } from "../inob/skeleton/packages/inob-core/dist/index.js";
import { createAiBrainBackend, getActiveSceneNpcIdsForRole } from "./serverRoute.ts";
import { ElevenLabsTtsBridge } from "./ttsBridge.ts";
import { loadAiEnv } from "./llmRouter.ts";
import { RIGGED_MOTIONS } from "../scripts/sync_inob_objects.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AI_ROOT = path.resolve(__dirname, "..");
const OBJECTS_DIR = path.join(AI_ROOT, "objects");

const RIGGED_IDS = ["boss", "manager", "sales", "customer-bakery", "customer-cafe", "product-analyst"];

function parseGlbJson(filePath) {
  const buf = readFileSync(filePath);
  assert.equal(buf.readUInt32LE(0), 0x46546c67, `${filePath} must have glTF header`);
  const jsonLen = buf.readUInt32LE(12);
  return { size: buf.length, json: JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")) };
}

async function main() {
  console.log("=== 1. Verifying Optimized VRM (55 bones + morphs) & GLB (20 animations) Budgets ===");
  for (const id of RIGGED_IDS) {
    const vrmPath = path.join(OBJECTS_DIR, id, "model.vrm");
    const glbPath = path.join(AI_ROOT, "characters", "glb", `${id}.glb`);

    const vrm = parseGlbJson(vrmPath);
    const vrmMB = vrm.size / 1e6;
    assert.ok(vrmMB < 1.0, `${id} VRM should stay < 1.0 MB for browser, got ${vrmMB.toFixed(2)} MB`);
    const vrmExt = vrm.json.extensions?.VRMC_vrm;
    assert.ok(vrmExt, `${id} VRM missing VRMC_vrm extension after optimize-models`);
    assert.equal(Object.keys(vrmExt.humanoid?.humanBones ?? {}).length, 55, `${id} VRM must have 55 humanBones`);

    const glb = parseGlbJson(glbPath);
    const glbMB = glb.size / 1e6;
    assert.ok(glbMB < 1.2, `${id} GLB should stay < 1.2 MB for browser, got ${glbMB.toFixed(2)} MB`);
    const animNames = (glb.json.animations ?? []).map((a) => a.name);
    for (const m of RIGGED_MOTIONS) {
      assert.ok(animNames.includes(m), `${id} GLB missing animation "${m}"`);
    }
    const morphCount = glb.json.meshes?.[0]?.primitives?.[0]?.targets?.length ?? 0;
    assert.equal(morphCount, 11, `${id} GLB must retain 11 facial/viseme morph targets`);
    console.log(`  ${id}: VRM ${(vrm.size / 1024).toFixed(1)} KB (55 VRM bones) | GLB ${(glb.size / 1024).toFixed(1)} KB (20 anims, 11 morphs)`);
  }

  console.log("\n=== 2. Verifying @inob/proxy Registry, Security & Asset Serving ===");
  const registry = createObjectRegistry({ objectsDir: OBJECTS_DIR, writeManifest: false });
  await registry.ready();
  const handler = createHandler({ registry, skipLocal: false });

  try {
    const listRes = await handler({ method: "GET", path: "/objects", headers: {}, body: new Uint8Array(), ip: "127.0.0.1" });
    assert.equal(listRes.status, 200);
    const listJson = JSON.parse(listRes.body);
    assert.equal(listJson.errors.length, 0, `Unexpected inob load errors: ${JSON.stringify(listJson.errors)}`);
    assert.equal(listJson.objects.length, 16, "Expected all 16 objects (15 AI personas + product-analyst player avatar)");

    const metaRes = await handler({ method: "GET", path: "/objects/boss/meta", headers: {}, body: new Uint8Array(), ip: "127.0.0.1" });
    assert.equal(metaRes.status, 200);
    assert.ok(!metaRes.body.includes("sk_"), "Public meta must NEVER leak API keys");
    const bossMeta = JSON.parse(metaRes.body);
    assert.equal(bossMeta.manifest.actions.filter((a) => a.source === "vrma").length, 20);

    const vrmaRes = await handler({
      method: "GET",
      path: "/objects/boss/files/animations/Point_Both_Hands.vrma",
      headers: {},
      body: new Uint8Array(),
      ip: "127.0.0.1",
    });
    assert.equal(vrmaRes.status, 200);
    assert.ok(vrmaRes.file && statSync(vrmaRes.file).size > 500, "Point_Both_Hands.vrma should resolve as downloadable asset");

    const secretBlocked = await handler({
      method: "GET",
      path: "/objects/boss/files/object.yaml",
      headers: {},
      body: new Uint8Array(),
      ip: "127.0.0.1",
    });
    assert.ok(secretBlocked.status === 403 || secretBlocked.status === 404, "Direct download of object.yaml must be denied");
    console.log(`  Registry loaded ${listJson.objects.length} objects with 0 errors; asset streaming + key isolation verified.`);

    console.log("\n=== 3. Verifying Simultaneous Multi-Object @inob/core Menus, Prompts & Tag Validator ===");
    const npcRiggedIds = ["boss", "manager", "sales", "customer-bakery", "customer-cafe"];
    const menus = new Map();
    for (const id of npcRiggedIds) {
      const pub = registry.getPublicObject(id);
      assert.ok(pub, `Missing public object ${id}`);
      const menu = buildMenu(pub.config, pub.manifest);
      assert.equal(menu.actions.length, 20, `${id} menu should expose all 20 rigged motions`);
      assert.ok(!menu.expressions.includes("aa") && !menu.expressions.includes("blink"), `${id} menu must hide visemes/blinks`);
      menus.set(id, { pub, menu });
      const prompt = buildPrompt({
        name: pub.config.name,
        persona: pub.persona,
        menu,
        history: [],
        contextLines: id === "boss" ? ["[15:30] User said to Manager Elena: \"Customer loves our butter cake!\""] : [],
        userText: "Hello!",
      });
      assert.ok(prompt.messages.length >= 2);
      assert.ok(prompt.messages[0].content.includes("Point_Both_Hands"), `${id} prompt missing 20-motion menu`);
    }

    const fakeBoss = finalizeReply(
      "<think>hmm</think>[action:Point_Both_Hands] [face:angry] Eh! Where is the report lah!",
      menus.get("boss").pub.config,
      menus.get("boss").pub.manifest,
      menus.get("boss").menu,
    );
    assert.equal(fakeBoss.action, "Point_Both_Hands");
    assert.equal(fakeBoss.face, "angry");
    assert.equal(fakeBoss.speech, "Eh! Where is the report lah!");

    const fakeBad = finalizeReply(
      "[action:Backflip_Impossible] [face:aa] Doing something weird.",
      menus.get("manager").pub.config,
      menus.get("manager").pub.manifest,
      menus.get("manager").menu,
    );
    assert.equal(fakeBad.action, undefined, "Invalid non-manifest action must be dropped by @inob/core");
    assert.equal(fakeBad.face, undefined, "Hidden viseme face tag must be dropped by @inob/core");
    console.log("  Simultaneous @inob/core prompt building + tag validation passed for all 5 rigged scene NPCs.");

    console.log("\n=== 4. E2E Live qwen3:8b -> @inob/core finalizeReply + Role & Distance Enforcement ===");
    const backend = createAiBrainBackend({ radiusMeters: 15 });
    assert.deepEqual(getActiveSceneNpcIdsForRole("sales"), ["boss", "manager", "customer-bakery", "customer-cafe"]);
    assert.deepEqual(getActiveSceneNpcIdsForRole("analyst"), ["boss", "manager", "sales"]);

    const progress = {
      role: "sales",
      elapsedSeconds: 300,
      meetingDeadlineSeconds: 1200,
      handbookOpened: true,
      pcUnlockedDesk: true,
      pcUnlockedColleague: false,
      laptopState: "desk",
      clientRequestsRead: false,
      leadsTotal: 50,
      leadsCalled: 12,
      leadsRejected: 9,
      leadsNoAnswer: 2,
      agencyDirectoryUnlocked: false,
      walkInsBooked: { bakery: false, cafe: false },
      furnitureDealHeard: false,
      notesCharCount: 40,
      crmEntryCount: 1,
      meetingStarted: false,
      meetingExchangeCount: 0,
    };

    // Place user near Manager (2m, unblocked) and Boss (10m, unblocked), while Cafe (18m) is >=15m and Bakery is behind a wall
    await backend.handleJsonApi("POST", "/api/ai/hear", {
      userPos: { x: 0, y: 0, z: 0 },
      userText: "Elena, I want to arrange our hands and explain the bakery layout properly lah!",
      characters: [
        { id: "manager", name: "Manager Elena", position: { x: 0, y: 0, z: 2 }, active: true },
        { id: "boss", name: "Boss Richard", position: { x: 0, y: 0, z: 10 }, active: true },
        { id: "customer-bakery", name: "Bakery Auntie Mei Lin", position: { x: 4, y: 0, z: 0 }, active: true },
        { id: "customer-cafe", name: "Cafe Owner", position: { x: 0, y: 0, z: 18 }, active: true },
      ],
      wallOccluders: [{ id: "bakery_partition", minX: 1.5, maxX: 1.7, minZ: -5, maxZ: 5, isOpen: false }],
    });

    const liveChat = await backend.handleJsonApi("POST", "/api/ai/chat", {
      targetId: "boss",
      userText: "Boss Richard, show me with your hands where I should put the presentation!",
      progress,
      preferProvider: "ollama",
    });
    assert.equal(liveChat.status, 200);
    assert.equal(liveChat.json.provider, "ollama");
    // Validate the live qwen3:8b output tags against @inob/core manifest validator
    const rawFromBrain = `${liveChat.json.actions[0] ? `[action:${liveChat.json.actions[0]}] ` : ""}${liveChat.json.faces[0] ? `[face:${liveChat.json.faces[0]}] ` : ""}${liveChat.json.spokenText}`;
    const validated = finalizeReply(rawFromBrain, menus.get("boss").pub.config, menus.get("boss").pub.manifest, menus.get("boss").menu);
    assert.ok(validated.speech.length > 0, "Validated speech should be non-empty");
    if (liveChat.json.actions[0]) {
      assert.equal(validated.action, liveChat.json.actions[0], "Live action tag must resolve cleanly in @inob/core manifest");
    }
    console.log(`  Live qwen3:8b -> @inob/core OK: action=${validated.action ?? "none"}, face=${validated.face ?? "none"}, text="${validated.speech}"`);

    console.log("\n=== 5. Verifying Live ElevenLabs TTS + ServerClipCache ===");
    const env = loadAiEnv();
    assert.ok(env.ELEVENLABS_API_KEY.startsWith("sk_"), "ELEVENLABS_API_KEY must be loaded from ai/.env");
    const tts = new ElevenLabsTtsBridge();
    const line = "Eh, did you call finish?";
    const missRes = await tts.synthesizeForCharacter({ characterId: "manager", text: line });
    assert.equal(missRes.cached, false);
    assert.equal(missRes.contentType, "audio/mpeg");
    assert.ok(missRes.bytes.length > 2000, `Expected real MP3 bytes from ElevenLabs, got ${missRes.bytes.length}`);

    const hitRes = await tts.synthesizeForCharacter({ characterId: "manager", text: line });
    assert.equal(hitRes.cached, true, "Second identical call must hit ClipCache without re-billing credits");
    assert.deepEqual(hitRes.bytes, missRes.bytes);
    const stats = tts.getStats();
    assert.equal(stats.misses, 1);
    assert.equal(stats.hits, 1);
    console.log(`  ElevenLabs TTS verified: ${missRes.bytes.length} bytes (${missRes.contentType}), 2nd call cached=true (hits=${stats.hits}, misses=${stats.misses}).`);
  } finally {
    registry.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
