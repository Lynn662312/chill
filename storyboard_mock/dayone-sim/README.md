# CareerSim Day One

Use Node.js 24 or newer and keep Ollama running. From this directory:

```powershell
npm ci
ollama pull qwen3:8b
npm start
```

Open [CareerSim](http://127.0.0.1:5173/) and select Sales or Product Analyst. Use WASD to move, V to switch view, and the dialogue bar to speak with a colleague. The existing desk, phone and meeting interactions are available in both career flows where applicable.

The local server uses Ollama by default. Set `AI_PROVIDER` to `openai` or `gemini` in the server environment or `ai/.env` to choose another provider. See [provider setup](../../ai/README.md#configure-the-brain).

Set `ELEVENLABS_API_KEY` in `ai/.env` for the assigned character voices. The server reads each voice from its character's `object.yaml`. If a line has no usable ElevenLabs audio, the game falls back to browser speech.

For a production build, run `npm run build`, set `NODE_ENV=production`, and run `npm start`. The server binds to 127.0.0.1 by default. Set `PORT` and `HOST` for a different binding.
