# CareerSim AI

## Play the simulation

Use Node.js 24 or newer. Run these commands from the repository root.

```powershell
npm --prefix storyboard_mock/dayone-sim ci
ollama pull qwen3:8b
npm --prefix storyboard_mock/dayone-sim start
```

Open [CareerSim](http://127.0.0.1:5173/). Pick Sales or Product Analyst. Use WASD to move and V to switch to third-person view. Type into the dialogue bar to talk to a colleague, or use the mic if your browser supports speech recognition.

The simulator serves the six approved animated character GLBs from /characters. It uses the role's player model, the scheduled office cast and the existing phone and meeting flows.

## Configure the brain

The server reads ai/.env and gives host environment variables precedence. Keep API keys on the server.

| AI_PROVIDER | Setup |
| --- | --- |
| ollama | Default locally. Keep Ollama running. OLLAMA_BASE_URL and OLLAMA_MODEL select the host and model. |
| openai | Set OPENAI_API_KEY, OPENAI_MODEL and OPENAI_BASE_URL. The base URL should include the version prefix, such as https://api.openai.com/v1. |
| gemini | Set GEMINI_API_KEY and GEMINI_MODEL. The router uses [Gemini's OpenAI-compatible endpoint](https://ai.google.dev/gemini-api/docs/openai). |
| auto | Tries enabled Ollama first, then configured OpenAI and Gemini. |

The optional standalone API remains available with `npm --prefix ai/inob run serve:careersim`. That API exposes the object registry, acoustic session handling, and server-side ElevenLabs clips when configured.

## Rebuild character assets

Use Blender with the VRM Add-on for Blender installed. Place the six original human GLBs under `.raw_models/` using the names in `scripts/char_anatomy.py`. The raw inputs are local files. From the repository root, run the following with Blender on your PATH or substitute its executable path.

```powershell
blender -b --python-exit-code 1 --python ai/scripts/rig_and_convert.py -- --all --output-dir ai/.previews/rebuild
```

The script corrects the upper-body mesh before fitting the rig, exports VRM and VRMA, then reimports both to write the animated GLB. Run `node ai/inob/skeleton-tools/scripts/optimize-models.mjs --base-color-gain=1.25` with the staged GLB and VRM paths to apply the character color adjustment and compress the files. Use `--base-color-gain=1.35` in a separate run for Boss's GLB and VRM to lift his dark suit by the same amount in the preview. Validate the outputs before replacing the published copies in `characters/`, `objects/` and the top-level GLB aliases. Rescan with `node ai/inob/skeleton/tools/inob-scan/dist/bin-scan.js ai/objects`.
