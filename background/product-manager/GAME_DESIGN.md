# Immersive PM workplace — game and HCI design

## Experience direction

Enter a place, not an application dashboard. The full viewport belongs to the office. A restrained ivory/sage/gold HUD borrows general exploration-game conventions: location/map at top left, explicit camera modes at top center, small utility controls at top right, and contextual prompts near the player. Existing Hi3D models remain the furniture. The avatar and UI are original procedural work, not Genshin characters or copied game assets.

Third-person is the default to establish embodiment and scale. First-person supports close inspection. Bird's-eye gives orientation and route planning. Changing views preserves player position; only choosing a destination moves the player. The office closes around the player in ground-level modes and becomes a cutaway in Bird's-eye.

The polish pass uses the supplied dual-monitor workstation across the desk area and the supplied conference set for two social spaces. The supplied office building sits beyond glazed windows across a planted courtyard. Timber grain, muted rugs and warm daylight establish a consistent material palette. The location control now opens a spatial map rather than a list; H or Settings hides the HUD, with a visible recovery button and Escape to restore it. Functional controls retain text labels and keyboard focus states.

## Jakob Nielsen's ten heuristics applied

| Heuristic | Concrete implementation |
|---|---|
| Visibility of status | Active camera highlight, current location, compass/map marker, loading progress and model failure status |
| Match to the real world | Recognizable office furniture, human eye height, named places and conventional walking controls |
| User control and freedom | Three explicit views, Escape, optional mouse lock, camera reset, Return to entrance and reversible HUD hiding |
| Consistency and standards | WASD/arrows, Shift, drag-to-look, numbered camera shortcuts, common focus and pressed states |
| Error prevention | Collision bounds, safe destination placement, diagonal speed normalization, input cleared on blur, movement paused during dialogs |
| Recognition rather than recall | Labeled camera buttons with Chinese equivalents, visible shortcut hints, nearby E prompt and an always-available controls button |
| Flexibility and efficiency | Keyboard, pointer, touch pad, optional mouse lock and location travel all access the same world |
| Aesthetic and minimalist design | No sidebar, task dashboard, persistent information cards or full label clutter while walking; details appear on request |
| Error recognition and recovery | Plain-language WebGL/model failures, Retry, continued exploration where possible and camera/position recovery |
| Help and documentation | Contextual controls in the scene, concise help dialog, setup guide and integration contract |

This is a project-specific application of the heuristics, not a claim of formal accessibility certification or a completed user study. Heuristic names are attributed to Jakob Nielsen; source: [Nielsen Norman Group, 10 Usability Heuristics for User Interface Design](https://www.nngroup.com/articles/ten-usability-heuristics/).

## Don Norman: action, understanding and feedback

The camera tabs, button outlines, pointer cursor, keycaps and nearby marker communicate where action is possible. The icon and text together act as signifiers; a decorative icon alone is not assumed to explain an interaction. This distinction follows [Don Norman, Signifiers, not affordances](https://jnd.org/signifiers-not-affordances/).

The mapping is spatial: forward means forward in the current view, a visible avatar locates the player, and the mini-map keeps office geography stable. The expanded floor plan places named destinations according to their world coordinates and shows the player's position. Controls name the intended action before it is taken; camera highlights, changed viewpoints, destination feedback and lighting updates make the result visible. The design separates changing the view from changing location so the player can predict the effect. These choices address the action/understanding gaps discussed in [NN/G, The Two UX Gulfs: Evaluation and Execution](https://www.nngroup.com/articles/two-ux-gulfs-evaluation-execution/).

## Accessibility and recovery choices

- Visible focus indicators and native buttons/selects/dialogs support keyboard operation. Modal dialogs contain focus and pause movement.
- The top HUD uses light translucent backing to remain legible over dark ceilings and bright floors. Camera state is conveyed by text and selection styling, not color alone.
- Narrow-screen utility and movement controls use 44px targets. A visible help button replaces keyboard-only instruction on touch screens.
- Pointer lock is opt-in. Escape releases it; drag-to-look always remains available. Losing focus clears held motion.
- Reduced-motion mode disables walking limb animation and orbit damping. Camera changes are immediate, without sweeping transitions or head bob.
- A location-information fallback remains available if 3D is unsupported. This is not a nonvisual equivalent of the spatial experience.

## Verification and remaining limits

Automated tests exercise three real camera transforms, correct first-person eye height, third-person avatar visibility, position continuity across camera changes, camera-relative keyboard movement, collisions, safe placement, dialog pause/resume, mouse lock/release, location travel, touch movement and error recovery. Desktop, Bird's-eye, first-person and mobile screenshots are inspected.

Furniture may retain source-model visual artifacts. The active model set is much lighter than the previous scans, but repeated instances still have rendering costs. Browser tests use headless Chrome and software rendering; they do not establish FPS or comfort on physical phones. The expanded map provides destination travel, not route planning; the mini-map remains schematic. Click-to-move uses collision stopping rather than route planning. The avatar is a simple original stand-in; this is an immersive workplace prototype, not Genshin-level character art or animation.

A practitioner-led usability session should next evaluate wayfinding, mode discoverability, touch comfort, contrast in all lighting conditions and whether new players recover without instructions. No measured usability improvement is claimed.
