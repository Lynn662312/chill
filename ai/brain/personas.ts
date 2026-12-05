import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const AI_OBJECTS_DIR = path.resolve(__dirname, "..", "objects");

export interface ParsedObjectMeta {
  id: string;
  name: string;
  tags: string[];
  aiEnabled: boolean;
  voiceId: string;
  voiceModel: string;
  voiceSpeed: number;
  personaMarkdown: string;
  rawYaml: string;
}

export interface RejectorLinePair {
  leadIndex: number;
  phone: string;
  shopName: string;
  ownerName: string;
  personaId: string;
  voiceId: string;
  turn1Hook: string;
  turn2Rejection: string;
}

function extractYamlScalar(raw: string, key: string): string {
  const m = raw.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return m ? m[1]!.trim().replace(/^["']|["']$/g, "") : "";
}

function extractSection(raw: string, section: string): string {
  const lines = raw.split(/\r?\n/);
  const idx = lines.findIndex((l) => new RegExp(`^${section}:\\s*$`).test(l));
  if (idx < 0) return "";
  const block: string[] = [];
  for (let i = idx + 1; i < lines.length; i++) {
    const l = lines[i]!;
    if (l.trim() && !/^\s/.test(l)) break;
    block.push(l);
  }
  return block.join("\n");
}

function extractVoiceField(raw: string, field: string): string {
  const voiceBlock = extractSection(raw, "voice");
  if (!voiceBlock) return "";
  const m = voiceBlock.match(new RegExp(`^\\s+${field}:\\s*(.+)$`, "m"));
  return m ? m[1]!.trim().replace(/^["']|["']$/g, "") : "";
}

export function loadAllPersonas(objectsDir = AI_OBJECTS_DIR): Map<string, ParsedObjectMeta> {
  const out = new Map<string, ParsedObjectMeta>();
  if (!existsSync(objectsDir)) return out;

  for (const ent of readdirSync(objectsDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const folder = path.join(objectsDir, ent.name);
    const yamlPath = path.join(folder, "object.yaml");
    const personaPath = path.join(folder, "persona.md");
    if (!existsSync(yamlPath)) continue;

    const rawYaml = readFileSync(yamlPath, "utf8");
    const id = extractYamlScalar(rawYaml, "id") || ent.name;
    const name = extractYamlScalar(rawYaml, "name") || id;
    const tagsRaw = extractYamlScalar(rawYaml, "tags").replace(/^\[|\]$/g, "");
    const tags = tagsRaw ? tagsRaw.split(",").map((s) => s.trim()).filter(Boolean) : [];
    const aiBlock = extractSection(rawYaml, "ai");
    const aiEnabled = !/enabled:\s*false/i.test(aiBlock);
    if (tags.includes("player-avatar")) continue;
    const voiceId = extractVoiceField(rawYaml, "voice_id");
    const voiceModel = extractVoiceField(rawYaml, "model") || "eleven_flash_v2_5";
    const speedRaw = Number(extractVoiceField(rawYaml, "speed") || "1");
    const personaMarkdown = existsSync(personaPath) ? readFileSync(personaPath, "utf8").trim() : "";

    out.set(id, {
      id,
      name,
      tags,
      aiEnabled,
      voiceId,
      voiceModel,
      voiceSpeed: Number.isFinite(speedRaw) ? speedRaw : 1,
      personaMarkdown,
      rawYaml,
    });
  }
  return out;
}

/**
 * 19 unique two-step Malaysian cold-call rejections spread across the 8 rejectee personas/voices.
 * Combined with 28 silent (no-pickup) leads and 3 real buyers (#29, #37, #44) = 50 total leads.
 */
export const TWO_STEP_REJECTORS: readonly RejectorLinePair[] = [
  {
    leadIndex: 1,
    phone: "555-0201",
    shopName: "Chong Char Kuey Teow",
    ownerName: "Uncle Ah Seng",
    personaId: "rejector-ah-seng",
    voiceId: "N2lVS1w4EtoT3dr4eOWO",
    turn1Hook: "Hello? Wait ah, my kuali catching fire already—how you know my shop number?!",
    turn2Rejection: "Aiyo, I fry char kuey teow only lah, computer website I press wrong later gas explode! Bye!",
  },
  {
    leadIndex: 3,
    phone: "555-0203",
    shopName: "Bee Herbal Tea Stall",
    ownerName: "Auntie Bee",
    personaId: "rejector-auntie-bee",
    voiceId: "Xb7hH8MSUJpSbSDYk0k2",
    turn1Hook: "Hello?? Who is this? How come you know my stall name, you scammer from overseas ah?!",
    turn2Rejection: "Haha nice try lah boy, my daughter told me never trust sales call one! Goodbye!",
  },
  {
    leadIndex: 5,
    phone: "555-0205",
    shopName: "Kevin Gadget Corner",
    ownerName: "Bro Kevin",
    personaId: "rejector-bro-kevin",
    voiceId: "IKne3meq5aSn9XLyUdCD",
    turn1Hook: "Yo bro, steady—wait, what your company actually do ah? Never heard before leh.",
    turn2Rejection: "Oh okay okay... actually my brother-in-law did one blinking website for me in 2011 lah, still working fine! Ciao!",
  },
  {
    leadIndex: 7,
    phone: "555-0207",
    shopName: "Siti Nasi Lemak",
    ownerName: "Kak Siti",
    personaId: "rejector-kak-siti",
    voiceId: "SAz9YHcvj6GT2YYXdXww",
    turn1Hook: "Hello? Sorry dik, customer shouting for nasi lemak here—what you calling for ah?",
    turn2Rejection: "Oh okay lah, if I suddenly interested and got extra cash I call you back ya, bye!",
  },
  {
    leadIndex: 9,
    phone: "555-0209",
    shopName: "Danny Car Audio",
    ownerName: "Boss Danny",
    personaId: "rejector-boss-danny",
    voiceId: "CwhRBWXzGAHq8TQ4Fs17",
    turn1Hook: "Ya, fast one—I got meeting in ten seconds. How I know your company legit or not?",
    turn2Rejection: "Haha, I think I found a better one already lah, cheaper too. Goodbye!",
  },
  {
    leadIndex: 11,
    phone: "555-0211",
    shopName: "Muthu Newspaper Stand",
    ownerName: "Uncle Muthu",
    personaId: "rejector-uncle-muthu",
    voiceId: "nPczCjzI2devNBz1zQrb",
    turn1Hook: "Hello?! Speak louder lah, outside lorry reversing! What company you from?!",
    turn2Rejection: "No need lah son, forty years I use paper receipt book also steady only! Take care ah, bye!",
  },
  {
    leadIndex: 13,
    phone: "555-0213",
    shopName: "Wendy Curtain House",
    ownerName: "Miss Wendy",
    personaId: "rejector-miss-wendy",
    voiceId: "XrExE9yKIg1WjnnlVkGX",
    turn1Hook: "Hmm...? Hello? Sorry I half-asleep lah... what you selling just now ah?",
    turn2Rejection: "Ohhh... okay... if I interested after I finish my nap I call you back ya... bye...",
  },
  {
    leadIndex: 15,
    phone: "555-0215",
    shopName: "Farid Motor Clinic",
    ownerName: "Abang Farid",
    personaId: "rejector-abang-farid",
    voiceId: "iP95p4xoKVk53GoZ742B",
    turn1Hook: "Yo boss, I halfway changing motorbike tyre here—what offer you got?",
    turn2Rejection: "Wah sounds shiok lah, but my wife holds all the bank card and she just glared at me—confirm NO lah bro, bye!",
  },
  {
    leadIndex: 17,
    phone: "555-0217",
    shopName: "Golden Mic Karaoke",
    ownerName: "Uncle Ah Seng",
    personaId: "rejector-ah-seng",
    voiceId: "N2lVS1w4EtoT3dr4eOWO",
    turn1Hook: "Hello? You want book karaoke room or what? Why calling my private number ah?",
    turn2Rejection: "Wah sell website ah? Sorry bro, unless you can sing one Hokkien song right now I hanging up lah! Bye!",
  },
  {
    leadIndex: 19,
    phone: "555-0219",
    shopName: "Wong Tailor Corner",
    ownerName: "Auntie Bee",
    personaId: "rejector-auntie-bee",
    voiceId: "Xb7hH8MSUJpSbSDYk0k2",
    turn1Hook: "Hello? How come you know my shop number? My neighbour give you ah?",
    turn2Rejection: "Aiyo no need website lah, my eyes blur already cannot stare at laptop! Thank you ah, bye!",
  },
  {
    leadIndex: 21,
    phone: "555-0221",
    shopName: "Teo Aircond Service",
    ownerName: "Bro Kevin",
    personaId: "rejector-bro-kevin",
    voiceId: "IKne3meq5aSn9XLyUdCD",
    turn1Hook: "Eh hello, aircond leaking ah? Wait—no? Then how I trust your company bro?",
    turn2Rejection: "Haha nice pitch lah, but my nephew doing diploma IT next year, free labour mah! Bye bro!",
  },
  {
    leadIndex: 23,
    phone: "555-0223",
    shopName: "Ros Kuih Tray",
    ownerName: "Kak Siti",
    personaId: "rejector-kak-siti",
    voiceId: "SAz9YHcvj6GT2YYXdXww",
    turn1Hook: "Yes hello? Speak fast ah, my kuih seri muka steaming now—who is this?",
    turn2Rejection: "Ooh okay okay, I ask my husband tonight then never call you back lah haha—bye dik!",
  },
  {
    leadIndex: 25,
    phone: "555-0225",
    shopName: "Goh Battery Shop",
    ownerName: "Boss Danny",
    personaId: "rejector-boss-danny",
    voiceId: "CwhRBWXzGAHq8TQ4Fs17",
    turn1Hook: "Hello? You from supplier or sales? Tell me in five seconds what you want.",
    turn2Rejection: "Hmm, sounds pricey lah, I just signed with another guy yesterday. Better luck next time ah, bye!",
  },
  {
    leadIndex: 27,
    phone: "555-0227",
    shopName: "Bala Spice Mill",
    ownerName: "Uncle Muthu",
    personaId: "rejector-uncle-muthu",
    voiceId: "nPczCjzI2devNBz1zQrb",
    turn1Hook: "Hello? Grinder machine very loud here! You selling chili powder or website ah?!",
    turn2Rejection: "Haha website cannot grind curry powder lah boy! My whole kampung already know my shop—bye!",
  },
  {
    leadIndex: 31,
    phone: "555-0231",
    shopName: "Jenny Foot Spa",
    ownerName: "Miss Wendy",
    personaId: "rejector-miss-wendy",
    voiceId: "XrExE9yKIg1WjnnlVkGX",
    turn1Hook: "Hello... wait, you want book foot massage or selling software to me ah?",
    turn2Rejection: "Aiyo I thought customer lah! Later I got free time I think about it and call you back ya, bye!",
  },
  {
    leadIndex: 33,
    phone: "555-0233",
    shopName: "Azman Burger Cart",
    ownerName: "Abang Farid",
    personaId: "rejector-abang-farid",
    voiceId: "iP95p4xoKVk53GoZ742B",
    turn1Hook: "Hello bro! Unless you ordering Ramly burger special cheese now, who is this?",
    turn2Rejection: "Haha sorry bro, my burger cart wheel only three feet wide, no budget for website lah! Safe drive, bye!",
  },
  {
    leadIndex: 39,
    phone: "555-0239",
    shopName: "Lau Plumbing Works",
    ownerName: "Uncle Ah Seng",
    personaId: "rejector-ah-seng",
    voiceId: "N2lVS1w4EtoT3dr4eOWO",
    turn1Hook: "Hello?! Water pipe burst here! Why you calling my phone now ah?!",
    turn2Rejection: "Pipe leaking already how I look at website lah bro! If I survive this flood maybe next year ah, bye!",
  },
  {
    leadIndex: 41,
    phone: "555-0241",
    shopName: "Chua Photo Print",
    ownerName: "Auntie Bee",
    personaId: "rejector-auntie-bee",
    voiceId: "Xb7hH8MSUJpSbSDYk0k2",
    turn1Hook: "Yes? ID photo RM 15 only—eh wait, you not customer ah? What company you from?",
    turn2Rejection: "Oh okay, I already got one young boy helping me post Facebook lah, thank you anyway ah, bye!",
  },
  {
    leadIndex: 47,
    phone: "555-0247",
    shopName: "Foo Car Polish",
    ownerName: "Boss Danny",
    personaId: "rejector-boss-danny",
    voiceId: "CwhRBWXzGAHq8TQ4Fs17",
    turn1Hook: "Hello? I waxing Mercedes here, very busy—how I know your company good or not?",
    turn2Rejection: "Haha okay lah, I think my friend's agency better deal already, thanks for calling ah. Goodbye!",
  },
];

export const PHONE_FUNNEL_COUNTS = {
  totalLeads: 50,
  noPickupCount: 28,
  twoStepRejectorCount: TWO_STEP_REJECTORS.length, // 19
  realBuyerCount: 3, // #29 Bakery, #37 Cafe, #44 Furniture
} as const;
