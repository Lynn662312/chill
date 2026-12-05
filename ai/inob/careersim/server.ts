import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { buildMenu, effectiveAi, finalizeReply } from "@inob/core";
import { createHandler, createNodeMiddleware, createObjectRegistry } from "@inob/proxy";
import { splitSentences } from "@inob/runtime";
import { scanGlb } from "@inob/scan";
import { ClipCache } from "@inob/tools/tts";
import { createAiBrainBackend, type Character } from "../../brain/serverRoute.ts";
import { loadAiEnv, type AiRuntimeEnv } from "../../brain/llmRouter.ts";
import { ElevenLabsTtsBridge } from "../../brain/ttsBridge.ts";

const OBJECTS = fileURLToPath(new URL("../../objects", import.meta.url));
const MODEL = /^\/api\/ai\/models\/(boss|manager|sales|product-analyst|customer-bakery|customer-cafe)\.glb$/;
const PLAYER = /^\/api\/ai\/players\/(sales|product-analyst)$/;
const PLAYER_FILE = /^\/api\/inob\/objects\/(sales|product-analyst)\/files\/player\.glb$/;
const MAX_JSON_BYTES = 65_536;
const glbUrl = (id: string) => new URL(`../../characters/glb/${id}.glb`, import.meta.url);

class RequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readJson(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_JSON_BYTES) {
      req.resume();
      throw new RequestError(413, "Request body is too large.");
    }
    chunks.push(bytes);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "Invalid JSON body.");
  }
}

function json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(value));
}

export async function createCareerSimServer(opts: { env?: AiRuntimeEnv; fetch?: typeof globalThis.fetch } = {}) {
  const env = opts.env ?? loadAiEnv();
  const registry = createObjectRegistry({ objectsDir: OBJECTS, writeManifest: false });
  await registry.ready();
  if (registry.errors().length) {
    registry.close();
    throw new Error("CareerSim object registry failed validation. Run npm run validate:careersim.");
  }
  const characters = new Map<string, Character>();
  for (const { id } of registry.listPublicObjects()) {
    const { config, manifest, persona } = registry.get(id)!;
    if (config.tags?.includes("player-avatar")) continue;
    const voice = config.voice && config.voice !== "none" && config.voice.provider === "elevenlabs" && config.voice.voice_id
      ? { id: config.voice.voice_id, model: config.voice.model ?? "eleven_flash_v2_5", speed: config.voice.speed ?? 1 }
      : undefined;
    const ai = effectiveAi(config);
    characters.set(id, {
      id, name: config.name ?? id, persona, voice, maxTokens: ai.max_tokens, temperature: ai.temperature ?? 0.72,
      dialogue(events, channel) {
        const visible = channel === "scene" && ai.enabled;
        const menu = buildMenu(config, manifest, { events });
        if (!visible) {
          menu.actions = [];
          menu.expressions = [];
        }
        menu.parts = [];
        return {
          menu,
          validate(raw) {
            const result = finalizeReply(raw, config, manifest, menu);
            return {
              spokenText: result.speech, actions: result.action ? [result.action] : [],
              faces: result.face ? [result.face] : [], event: result.events[0],
            };
          },
        };
      },
    });
  }
  const fetcher = opts.fetch ?? globalThis.fetch;
  const backend = createAiBrainBackend({
    characters, env, fetch: fetcher, tts: new ElevenLabsTtsBridge(new ClipCache(128), env, fetcher),
    splitSpeech: (text) => splitSentences(text).map((sentence) => sentence.speech),
  });
  const assets = createNodeMiddleware(createHandler({ registry, log: () => {} }), { base: "/api/inob" });
  const playerManifests = new Map<string, { scan: Awaited<ReturnType<typeof scanGlb>>; hash: string }>();
  const server = createServer((req, res) => {
    void handle(req, res).catch((error) => {
      if (res.destroyed || res.headersSent) { res.destroy(); return; }
      if (error instanceof RequestError) json(res, error.status, { error: error.message });
      else json(res, 500, { error: "CareerSim AI request failed." });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const pathname = (req.url ?? "/").split("?")[0] ?? "/";
    const method = req.method ?? "GET";
    const origin = req.headers.origin;
    if (method === "POST" && origin) {
      const originHost = URL.canParse(origin) ? new URL(origin).host : "";
      if (!originHost || originHost !== req.headers.host) throw new RequestError(403, "Use the game server's same-origin AI proxy.");
    }
    const player = PLAYER.exec(pathname)?.[1];
    if (player && method === "GET") {
      const meta = registry.getPublicObject(player)!;
      let model = playerManifests.get(player);
      if (!model) {
        const bytes = await readFile(glbUrl(player));
        model = { scan: await scanGlb(bytes), hash: createHash("sha256").update(bytes).digest("hex") };
        playerManifests.set(player, model);
      }
      json(res, 200, {
        ...meta,
        config: { ...meta.config, model: "player.glb", ai: { enabled: false }, voice: "none" },
        manifest: { ...meta.manifest, ...model.scan, model_type: "glb", source_hashes: { "player.glb": model.hash } },
      });
      return;
    }
    const model = MODEL.exec(pathname)?.[1] ?? PLAYER_FILE.exec(pathname)?.[1];
    if (model && (method === "GET" || method === "HEAD")) {
      const url = glbUrl(model);
      const info = await stat(url);
      res.writeHead(200, {
        "content-type": "model/gltf-binary", "content-length": info.size,
        "cache-control": "no-cache", "x-content-type-options": "nosniff",
      });
      if (method === "HEAD") res.end();
      else await pipeline(createReadStream(url), res);
      return;
    }
    if (method === "GET" && (pathname === "/api/inob/objects" || pathname.startsWith("/api/inob/objects/"))) {
      assets(req, res, () => json(res, 404, { error: "Character asset not found." }));
      return;
    }
    if (!pathname.startsWith("/api/ai/")) {
      json(res, 404, { error: "Unknown AI route." });
      return;
    }
    const ac = new AbortController();
    const disconnect = () => { if (!res.writableEnded) ac.abort(); };
    res.once("close", disconnect);
    try {
      const token = req.headers["x-careersim-session"];
      const body = method === "POST" ? await readJson(req) : undefined;
      const response = await backend.handleJsonApi(method, pathname, body, typeof token === "string" ? token : undefined, ac.signal);
      if (res.destroyed) return;
      if ("bytes" in response) {
        res.writeHead(200, { "content-type": response.contentType, "cache-control": "private, no-store" });
        res.end(response.bytes);
      } else json(res, response.status, response.json);
    } finally {
      res.off("close", disconnect);
    }
  }

  server.on("close", () => registry.close());
  return server;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const server = await createCareerSimServer();
  const host = process.env.AI_HOST ?? "127.0.0.1";
  const port = Number(process.env.AI_PORT ?? 8787);
  server.listen(port, host, () => console.log(`CareerSim AI listening at http://${host}:${port}`));
}
