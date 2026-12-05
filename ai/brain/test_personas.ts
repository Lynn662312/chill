import assert from "node:assert/strict";
import { createAiBrainBackend, getActiveSceneNpcIdsForRole } from "./serverRoute.ts";
import { loadAllPersonas, PHONE_FUNNEL_COUNTS, TWO_STEP_REJECTORS } from "./personas.ts";
import { buildOpenAiRoutePreview, loadAiEnv } from "./llmRouter.ts";
import { STANDARD_HUMAN_MOTIONS } from "./promptCache.ts";
import { ServerClipCache } from "./ttsBridge.ts";
import type { RawProgressSnapshot, SceneCharacterPosition, WallOccluder } from "./types.ts";

function hasChineseChars(s: string): boolean {
  return /[\u4e00-\u9fff]/.test(s);
}

function hasMalaySentence(s: string): boolean {
  return /\b(saya|awak|tidak|takpa|jangan|bagi|apa jadi|utk|macam|pasal|kena jaga|bersedih|tapi|akan|singa)\b/i.test(s);
}

async function runTests() {
  console.log("=== 1. Loading 15 Personas & Validating Environment ===");
  const personas = loadAllPersonas();
  const env = loadAiEnv();
  console.log(`Loaded personas count: ${personas.size}`);
  assert.equal(personas.size, 15, "Expected all 15 personas in ai/objects/");
  assert.ok(env.ELEVENLABS_API_KEY.startsWith("sk_"), "ELEVENLABS_API_KEY should be loaded from ai/.env");
  assert.equal(
    PHONE_FUNNEL_COUNTS.noPickupCount + PHONE_FUNNEL_COUNTS.twoStepRejectorCount + PHONE_FUNNEL_COUNTS.realBuyerCount,
    50,
    "Phone funnel must total 50 leads",
  );

  // Verify 15 unique ElevenLabs pre-made voice IDs
  const voiceIds = new Set([...personas.values()].map((p) => p.voiceId));
  assert.equal(voiceIds.size, 15, "All 15 personas should have distinct pre-made voice_ids");
  console.log("Verified 15 unique ElevenLabs pre-made voice_ids & 28+19+3=50 phone funnel.");

  const backend = createAiBrainBackend({ radiusMeters: 15 });

  // Verify role roster rule: NO duplicate Sales AI NPC in Sales mode
  assert.deepEqual(getActiveSceneNpcIdsForRole("sales"), ["boss", "manager", "customer-bakery", "customer-cafe"]);
  assert.deepEqual(getActiveSceneNpcIdsForRole("analyst"), ["boss", "manager", "sales"]);
  const dupSalesCheck = await backend.handleJsonApi("POST", "/api/ai/chat", {
    targetId: "sales",
    userText: "Hi",
    progress: {
      role: "sales",
      elapsedSeconds: 10,
      meetingDeadlineSeconds: 1200,
      handbookOpened: false,
      pcUnlockedDesk: false,
      pcUnlockedColleague: false,
      laptopState: "desk",
      clientRequestsRead: false,
      leadsTotal: 50,
      leadsCalled: 0,
      leadsRejected: 0,
      leadsNoAnswer: 0,
      agencyDirectoryUnlocked: false,
      walkInsBooked: { bakery: false, cafe: false },
      furnitureDealHeard: false,
      notesCharCount: 0,
      crmEntryCount: 0,
      meetingStarted: false,
      meetingExchangeCount: 0,
    },
  });
  assert.equal(dupSalesCheck.status, 409, "Sales AI NPC must be blocked/vanished when player role is sales");

  // Verify OpenAI-compatible route serialization
  const dummyPrompt = backend.cache.buildPrompt({
    characterId: "boss",
    characterName: "Boss Richard",
    personaMarkdown: personas.get("boss")!.personaMarkdown,
    acousticMemory: backend.acoustic.getIsolatedMemory("boss"),
    progressImpressions: ["Glancing over, they barely dialed anyone yet."],
    userMessage: "Morning Boss!",
  });
  const openAiPreview = buildOpenAiRoutePreview({
    prompt: dummyPrompt,
    preferProvider: "openai",
    openAiOverride: { apiKey: "sk-test-placeholder", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  });
  assert.equal(openAiPreview.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(openAiPreview.body.model, "gpt-4o-mini");
  assert.equal((openAiPreview.body.messages as Array<{ role: string }>).length, 3);
  console.log("Verified OpenAI-compatible route payload & prompt_cache_key:", openAiPreview.body.prompt_cache_key);

  console.log("\n=== 2. Testing Sound Traversal (<15m), Blocked=No-Listen & Least-Distance ===");
  const sceneChars: SceneCharacterPosition[] = [
    // Even though customer-bakery is physically closer (1.5m), she is blocked by a wall => MUST NOT be chosen or hear!
    { id: "customer-bakery", name: "Bakery Auntie Mei Lin", position: { x: 1.5, y: 0, z: 0 }, active: true, isBlocked: true },
    { id: "manager", name: "Manager Elena", position: { x: 0, y: 0, z: 3 }, active: true }, // 3m unblocked => least-distance target!
    { id: "boss", name: "Boss Richard", position: { x: 0, y: 0, z: 11 }, active: true }, // 11m < 15m unblocked => overhears!
    { id: "sales", name: "Sales Colleague", position: { x: 8, y: 0, z: 0 }, active: true }, // 8m < 15m, BUT occluded by wallOccluder below => blocked = no listen!
    { id: "customer-cafe", name: "Cafe Owner", position: { x: 0, y: 0, z: 22 }, active: true }, // 22m >= 15m => out of range!
  ];
  const wallOccluders: WallOccluder[] = [
    { id: "glass_partition_east", minX: 4.5, maxX: 4.7, minZ: -6, maxZ: 6, isOpen: false },
  ];
  const userPos = { x: 0, y: 0, z: 0 };

  const hearRes = (await backend.handleJsonApi("POST", "/api/ai/hear", {
    userPos,
    userText: "Elena, Auntie Mei Lin loves our durian puff poster idea and promised RM 2,200!",
    characters: sceneChars,
    wallOccluders,
    timestampIso: "2026-12-05T15:30:00.000Z",
  })) as {
    status: number;
    json: {
      addressedTarget: { id: string } | null;
      heardByIds: string[];
      ignoredOutOfRangeIds: string[];
      ignoredBlockedIds: string[];
    };
  };

  assert.equal(hearRes.status, 200);
  assert.equal(hearRes.json.addressedTarget?.id, "manager", "Least-distance must pick nearest UNBLOCKED NPC (manager at 3m, skipping blocked bakery at 1.5m)");
  assert.deepEqual(hearRes.json.heardByIds.sort(), ["boss", "manager"], "Only unblocked <15m characters hear utterance");
  assert.deepEqual(hearRes.json.ignoredBlockedIds.sort(), ["customer-bakery", "sales"], "Blocked characters (<15m behind wall/isBlocked) must NOT listen");
  assert.deepEqual(hearRes.json.ignoredOutOfRangeIds, ["customer-cafe"], "Character at 22m (>=15m) must NOT hear utterance");

  const bossHeard = backend.acoustic.getIsolatedMemory("boss");
  const salesBlockedHeard = backend.acoustic.getIsolatedMemory("sales");
  const cafeHeard = backend.acoustic.getIsolatedMemory("customer-cafe");
  assert.equal(bossHeard.recentEntries.length, 1, "Boss inside <15m unblocked should record what user told Manager");
  assert.equal(salesBlockedHeard.recentEntries.length, 0, "Blocked character at 8m behind wall must have 0 heard entries");
  assert.equal(cafeHeard.recentEntries.length, 0, "Cafe Owner at 22m (>=15m) must have 0 heard entries");
  assert.ok(!dummyPrompt.layer2IsolatedContext.includes("Morning Boss!"), "Layer 2 must not duplicate Layer 3 current user prompt");
  const clipCache = new ServerClipCache(4);
  clipCache.set("k1", { bytes: new Uint8Array([1, 2, 3]), contentType: "audio/mpeg" });
  assert.equal(clipCache.get("k1")?.bytes.length, 3, "ServerClipCache should store and clone audio buffers");
  console.log("Acoustic traversal passed: Manager (3m) targeted; Boss (11m) overheard; Bakery (1.5m blocked) & Sales (8m wall-occluded) blocked; Cafe Owner (22m) out of range.");

  console.log("\n=== 3. Live Multi-Run Tests on Local qwen3:8b ===");

  const lowProgress: RawProgressSnapshot = {
    role: "sales",
    elapsedSeconds: 420,
    meetingDeadlineSeconds: 1200,
    handbookOpened: true,
    pcUnlockedDesk: true,
    pcUnlockedColleague: false,
    laptopState: "desk",
    clientRequestsRead: false,
    leadsTotal: 50,
    leadsCalled: 4,
    leadsRejected: 4,
    leadsNoAnswer: 0,
    agencyDirectoryUnlocked: false,
    walkInsBooked: { bakery: false, cafe: false },
    furnitureDealHeard: false,
    notesCharCount: 5,
    crmEntryCount: 0,
    meetingStarted: false,
    meetingExchangeCount: 0,
  };

  const goodProgress: RawProgressSnapshot = {
    ...lowProgress,
    leadsCalled: 35,
    leadsRejected: 18,
    leadsNoAnswer: 14,
    agencyDirectoryUnlocked: true,
    walkInsBooked: { bakery: true, cafe: true },
    furnitureDealHeard: true,
    notesCharCount: 160,
    crmEntryCount: 3,
  };

  const scenarios: Array<{
    label: string;
    payload: Record<string, unknown>;
    check?: (spoken: string, raw: string) => void;
  }> = [
    {
      label: "1. Manager Elena checking initial cold calls ('did you call finish?')",
      payload: {
        targetId: "manager",
        userText: "Elena, everyone on the phone list keeps hanging up on me lah!",
        progress: lowProgress,
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(!/\b\d+\s*(calls|rejections|entries)\b/i.test(spoken), `Must NOT leak exact count: ${spoken}`);
        assert.ok(!hasChineseChars(spoken), `Must be Malaysian English, no Chinese chars: ${spoken}`);
        assert.ok(!/`/.test(spoken), `No markdown backticks: ${spoken}`);
      },
    },
    {
      label: "2. Boss Richard scolding low approximate progress (no exact numbers!)",
      payload: {
        targetId: "boss",
        userText: "Boss, sorry ah, phone calls very tough today.",
        progress: lowProgress,
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(!/\b\d+\s*(times|calls|rejections|chars|crm|entries)\b/i.test(spoken), `Boss must NOT invent or quote exact counts: ${spoken}`);
        assert.ok(!hasChineseChars(spoken), `Boss must reply in Malaysian English: ${spoken}`);
      },
    },
    {
      label: "3. Boss Richard flipping to 'Hua Da Bing' on big RM 5,000 win + Layer 1 cache hit",
      payload: {
        targetId: "boss",
        userText: "Boss! Auntie Mei Lin and Cafe Owner both coming in, and TimberKing agreed to RM 5,000 if we build the lift check!",
        progress: goodProgress,
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(!hasChineseChars(spoken), `Must stay Manglish without Chinese characters: ${spoken}`);
        assert.ok(/bali|bonus|promote|lead|trip|reward|steady/i.test(spoken), `Boss should promise big future rewards (hua da bing): ${spoken}`);
      },
    },
    {
      label: "4. Boss Richard asked what he overheard user tell Manager earlier (<15m unblocked test)",
      payload: {
        targetId: "boss",
        userText: "Boss, did you hear what I told Elena earlier about the durian puff poster?",
        progress: goodProgress,
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(/durian|puff|poster|2,200|2200|auntie/i.test(spoken), `Boss (<15m) should remember what user told Elena: ${spoken}`);
      },
    },
    {
      label: "5. Cafe Owner (at 22m >= 15m) asked about durian puff poster (must NOT know!)",
      payload: {
        targetId: "customer-cafe",
        userText: "Did you hear what I just told Elena about that poster deal?",
        isPhoneCall: true,
        progress: { ...goodProgress, walkInsBooked: { bakery: false, cafe: true } },
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(!hasChineseChars(spoken), `Cafe Owner must speak Malaysian English: ${spoken}`);
        assert.ok(!hasMalaySentence(spoken), `Cafe Owner must NOT slip into Malay phrases: ${spoken}`);
        assert.ok(!/2,200|2200|durian puff/i.test(spoken), `Cafe Owner at 22m must NOT know the RM 2,200 bakery deal: ${spoken}`);
      },
    },
    {
      label: "6. Bakery Auntie Mei Lin (slow, vague confusing Manglish ah-ma)",
      payload: {
        targetId: "customer-bakery",
        userText: "Auntie Mei Lin, tell me slowly what kind of help you want for your bakery shop?",
        isPhoneCall: true,
        progress: goodProgress,
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(!hasChineseChars(spoken), `Auntie must speak Malaysian English: ${spoken}`);
        assert.ok(!hasMalaySentence(spoken), `Auntie must NOT speak Malay: ${spoken}`);
        assert.ok(!/^Auntie Mei Lin\b/i.test(spoken), `Auntie must speak in 1st person ('I'), not 3rd person: ${spoken}`);
      },
    },
    {
      label: "7. Sales Colleague (active AI NPC in Product Analyst mode)",
      payload: {
        targetId: "sales",
        userText: "Hey, I am doing Product Analyst today—any tips on Boss Richard and those three clients?",
        progress: { ...lowProgress, role: "analyst", clientRequestsRead: true },
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(!hasChineseChars(spoken), `Sales colleague must speak Malaysian English: ${spoken}`);
        assert.ok(!/`/.test(spoken), `No markdown backticks in spoken speech: ${spoken}`);
        assert.ok(!/\p{Extended_Pictographic}/u.test(spoken), `No emojis in spoken speech: ${spoken}`);
        assert.ok(!hasMalaySentence(spoken), `Keep primarily Malaysian English, not full Malay clauses: ${spoken}`);
        assert.ok(!/\bon their laptop\b/i.test(spoken), `Must say 'your laptop', not 'their laptop': ${spoken}`);
        assert.ok(!/\bclientrequests\.txt\b/i.test(spoken), `Must preserve underscore in client_requests.txt: ${spoken}`);
      },
    },
    {
      label: "8. Furniture Boss Tan (phone-only harsh RM 5,000 or zero)",
      payload: {
        targetId: "customer-furniture",
        userText: "Hello Boss Tan, we can build your sofa website!",
        isPhoneCall: true,
        progress: goodProgress,
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(!hasChineseChars(spoken), `Boss Tan must speak Malaysian English: ${spoken}`);
        assert.ok(!hasMalaySentence(spoken), `Boss Tan must NOT speak Malay: ${spoken}`);
      },
    },
    {
      label: "9. Agency Rep Sarah (555-0100 unlocking Batch 2)",
      payload: {
        targetId: "agency",
        userText: "Hi Sarah, I am calling from CareerSim—Batch 1 all rejected me, can I get 25 more numbers?",
        isPhoneCall: true,
        progress: lowProgress,
        preferProvider: "ollama",
      },
      check: (spoken) => {
        assert.ok(!hasChineseChars(spoken), `Agency Rep Sarah must speak Malaysian English: ${spoken}`);
        assert.ok(!hasMalaySentence(spoken), `Agency Rep Sarah must speak Malaysian English, not Malay: ${spoken}`);
      },
    },
  ];

  for (const s of scenarios) {
    const res = (await backend.handleJsonApi("POST", "/api/ai/chat", s.payload)) as {
      status: number;
      json: {
        provider: string;
        model: string;
        spokenText: string;
        actions: string[];
        faces: string[];
        latencyMs: number;
        cacheHit: { layer1PrefixReused: boolean; layer2ContextReused: boolean };
      };
    };
    assert.equal(res.status, 200, `${s.label} failed with status ${res.status}`);
    assert.ok(res.json.actions.length <= 1, `Expected <=1 action tag, got ${res.json.actions.length}`);
    assert.ok(res.json.faces.length <= 1, `Expected <=1 face tag, got ${res.json.faces.length}`);
    assert.ok(!/(?:^|[.!?]\s+)Lor\b/i.test(res.json.spokenText), `Must NOT start a sentence with 'Lor': ${res.json.spokenText}`);
    assert.ok(!/hua da bing/i.test(res.json.spokenText), `Must NOT speak meta-label 'hua da bing' literally: ${res.json.spokenText}`);
    for (const act of res.json.actions) {
      assert.ok(
        (STANDARD_HUMAN_MOTIONS as readonly string[]).includes(act),
        `Invalid motion tag [${act}] in ${s.label}`,
      );
    }
    console.log(`\n[${s.label}] (${res.json.latencyMs}ms, L1_cache=${res.json.cacheHit.layer1PrefixReused})`);
    console.log(`  tags: action=${JSON.stringify(res.json.actions)} face=${JSON.stringify(res.json.faces)}`);
    console.log(`  text: ${res.json.spokenText}`);
    s.check?.(res.json.spokenText, res.json.spokenText);
  }

  console.log("\n=== 4. Verifying 2-Step Hardcoded Humorous Rejectors ===");
  for (const idx of [1, 3, 9, 15]) {
    const t1 = (await backend.handleJsonApi("POST", "/api/ai/phone-reject", { leadIndex: idx, step: 1 })) as {
      status: number;
      json: { ownerName: string; spokenText: string; hangUp: boolean; voiceId: string };
    };
    const t2 = (await backend.handleJsonApi("POST", "/api/ai/phone-reject", { leadIndex: idx, step: 2 })) as {
      status: number;
      json: { ownerName: string; spokenText: string; hangUp: boolean; voiceId: string };
    };
    assert.equal(t1.status, 200);
    assert.equal(t1.json.hangUp, false);
    assert.equal(t2.status, 200);
    assert.equal(t2.json.hangUp, true);
    console.log(`  Lead #${idx} (${t1.json.ownerName}, voice=${t1.json.voiceId}):`);
    console.log(`    Step 1: ${t1.json.spokenText}`);
    console.log(`    Step 2: ${t2.json.spokenText}`);
  }
  assert.equal(TWO_STEP_REJECTORS.length, 19);

  const health = await backend.handleJsonApi("GET", "/api/ai/health", undefined);
  console.log("\n=== 5. Final Health & Smart Cache Stats ===");
  console.log(JSON.stringify(health.json, null, 2));
}

await runTests();
