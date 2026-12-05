# Third-party code and asset provenance

The furniture and exterior building come from four selected files in the user's `3d_assets/` folder; the folder currently contains seven supplied GLBs. The active set is listed in `README.md`. Original files remain unchanged; runtime derivatives and source mapping are in `../public/models/workplace/manifest.json`. Model licensing is not reassigned by this project.

- Three.js 0.180.0: https://github.com/mrdoob/three.js — MIT. Renderer, OrbitControls, GLTFLoader and its bundled Meshopt decoder. The public output includes `THREE-LICENSE.txt`.
- meshoptimizer: https://github.com/zeux/meshoptimizer — MIT. Geometry simplification, compression and decoding. The public output includes `MESHOPT-LICENSE.md`.
- glTF Transform: https://github.com/donmccurdy/glTF-Transform — MIT. Asset preparation through the existing background toolchain.
- Sharp: https://github.com/lovell/sharp — Apache-2.0. Development-only texture resizing.
- Vite 6.4.6: https://github.com/vitejs/vite — MIT. Build tooling.
- Playwright 1.56.1: https://github.com/microsoft/playwright — Apache-2.0. Browser tests.

Tooling license files remain in the installed packages. Google Fonts optionally supplies DM Sans and Manrope; no font binaries are redistributed. System fonts work when unavailable.

The office shell, placement, navigation and interface were authored for CareerSim. No source from the previously discovered third-party office demos is used. One retained historical runtime workstation is cropped to exclude detached scan fragments; it is no longer loaded by the active scene. No paid model generation was performed.
