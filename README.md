# CareerSim

Start the integrated game from `storyboard_mock/dayone-sim`. Its existing career chooser opens the Sales office or the Product Manager studio and runs the corresponding Day One mission. [Setup and controls](storyboard_mock/dayone-sim/README.md)

- `3d_assets/` contains Hi3D source art. The game loads the optimized models in `background/public/models/`.
- `ai/` is reserved for the character work.
- `storyboard_mock/dayone-sim/` contains the career chooser, gameplay, office tools and simulation server.
- `background/` contains the shared office and Sales assets. `background/product-manager/` contains the Product Manager workplace.

[Production spec](PRODUCTION_SPEC.md) · [Storyline](STORYLINE.md) · [Asset checklist](doc/Asset_Requirements_Audit.md)

## Run the main game

The React storyboard is the entry point for both careers. Use Node.js 24, Git, and Git LFS. For a new checkout run the following in PowerShell.

```powershell
git lfs install
git clone --branch 3d-game https://github.com/Lynn662312/chill.git
cd chill
git lfs pull --include="background/public/models/**"
cd storyboard_mock/dayone-sim
npm.cmd install
```

Create the local server settings once. If you already have a .env file in this folder, edit that file.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Choose `AI_PROVIDER=gemini` or `AI_PROVIDER=openai`. For Gemini, set `GEMINI_API_KEY` and `GEMINI_MODEL` to a model enabled for your project. For OpenAI, set `OPENAI_API_KEY` and optionally `OPENAI_MODEL` (default `gpt-5.4-mini`). All provider calls stay on the Express server. Missing keys, missing Gemini model or provider failures use scripted dialogue and deterministic scoring. Microphone and playback still use browser speech services. Keep `.env` local; see the [backend setup and test guide](storyboard_mock/dayone-sim/README.md).

From an existing installation on this computer, start the game with these commands.

```powershell
cd C:\Users\User\myProject\careerSim\chill\storyboard_mock\dayone-sim
npm.cmd run dev
```

Open [the career chooser](http://localhost:3000). **Become a Sales** starts on the Sales floor. **Become a Product Analyst** starts in the Product Manager studio. Move with WASD or the arrow keys, drag to look, and press V to change view. Click the handbook for the PC passwords. Both roles can use the desk phone, Android phone, synced notes and Windows laptop. Carry the laptop to the glass meeting room and click the HDMI cable to present.

## Run a production build

Use a Node host that can run Express. Check out the entire repository and download its runtime models with Git LFS before building. Run the install, build and start commands from `storyboard_mock/dayone-sim`. Set `NODE_ENV=production` and supply the selected provider settings as server secrets. The server listens on `PORT`, or 3000 locally. Keep the server TypeScript modules and `src/logic/` alongside `dist/`; deploy the entire server project, not just the browser build.

```powershell
npm.cmd install --include=dev
npm.cmd run build
$env:NODE_ENV = "production"
npm.cmd start
```

On macOS, Linux and most deployment dashboards, use `npm` in place of `npm.cmd`. Check [API health](http://localhost:3000/api/health) for the active `provider`, `hasApiKey`, `hasModel` and boolean `keyAvailability`. It never returns keys or backend URLs. Saving `.env` changes takes effect after a server restart.

The [asset audit](doc/Asset_Requirements_Audit.md#8-integrated-game-asset-checklist) records what is playable and which character assets are pending. The [standalone Sales demo](http://127.0.0.1:5180/sales.html) is the design reference when its own dev server is running.
