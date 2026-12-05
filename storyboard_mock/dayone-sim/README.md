# Running the integrated game

Use Node.js 24, Git and Git LFS. From the repository root, download the runtime models and start the app.

```sh
git lfs install
git lfs pull --include="background/public/models/**"
cd storyboard_mock/dayone-sim
npm install
npm run dev
```

Open [CareerSim on localhost](http://localhost:3000). On Windows PowerShell, use `npm.cmd` if script execution is restricted.

Both buttons launch the same simulation server. **Become a Sales** starts the Sales Executive shift on the BeliFlow sales floor. **Become a Product Analyst** starts the product planning shift in the Product Manager studio. Walk with WASD or the arrow keys, drag to look, and use V to switch views. Click the handbook for the desk and colleague PC passwords. Carry the laptop to the glass meeting room to present.

For live NPC conversations, meeting Q&A and scoring a shift with activity, set `OPENAI_API_KEY` on the server. For local development, copy `.env.example` to `.env` in this folder, enter your own key, and restart the server. The scene, office tools and zero-activity evaluation work without a key.

`npm run build` packages the UI, the updated Blender interiors, supplied Hi3D models and model library notices in `dist/`. Run the Express server with `NODE_ENV=production` to serve the build and the simulation API together.

With the app running, the team can verify both role choices, desk devices and meeting-room paths by running `node tools/dayone-playthrough.mjs` from `background/` with its Playwright dependencies installed.

[Production spec](../../PRODUCTION_SPEC.md) · [Storyline](../../STORYLINE.md) · [Asset checklist](../../doc/Asset_Requirements_Audit.md)
