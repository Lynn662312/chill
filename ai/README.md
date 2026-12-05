# CareerSim character speech

The game uses the 15 character profiles in `voices.json` for office, meeting and phone dialogue. The catalog contains the voice ID, model and speed from the corresponding `ai/objects/<character>/object.yaml` files in the `feat/ai-characters` commit `cf28a1a`. CareerSim assigns those profiles using its own roster and lead numbers.

The Express server calls `brain/ttsBridge.ts` with its server-side speech configuration. The bridge uses the original INOB clip cache and license under `inob/`. Captions arrive in the dialogue response. Optional audio is available through a browser-bound `/api/speech/:audioId` receipt, with browser speech as the fallback.

The current game loads provider configuration from `storyboard_mock/dayone-sim/.env`. Its Gemini and OpenAI adapters, session memory, hearing policy, grading and 3D office belong to that application. [Run the game](../storyboard_mock/dayone-sim/README.md)
