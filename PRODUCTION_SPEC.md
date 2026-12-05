# CareerSim — Complete Production Spec (3D Assets, Storyline, Conversations & AI Backend)

This blueprint is written for **3D Artists, Technical Artists, Frontend Developers, and Backend/AI Engineers** rebuilding a CareerSim-style 3D career simulator with **custom 3D assets** and a **custom AI brain**.

---

## 1. Visual Style, UI Shell & Typography

- **Aesthetic Direction:** Warm, bright modern architectural corporate studio — natural light oak planks, walnut furniture, matte charcoal aluminum glass partitions, ceramic white planters, brass accents, daylight windows.
- **Typography:**
  - **Display Title (`CAREER SIM`):** Crisp clean white + black condensed display (`Barlow Condensed`, no heavy black 3D shadow behind it).
  - **Primary UI Font:** Clean modern sans-serif (`Plus Jakarta Sans`).
  - **Handbook Font:** Natural handwritten ink font (`Caveat` on warm cream ruled notebook paper with a faint red left margin).
  - **Code / Terminal / Clock Font:** `JetBrains Mono`.
- **Minimal HUD Rules (Zero Screen Clutter):**
  - **Top-Right Corner ONLY:** Retain **only 2 buttons**: `1st View` / `3rd View` toggle (hotkey `V`) and `End Day`.
  - **Top-Center (Active Speech Only):** Compact translucent live caption bar showing speaker (`Boss Richard`, `Manager Elena`, `Sales Alex`, `Bakery Auntie Mei Lin`, `Cafe Owner Marcus`, `Furniture Boss Tan`, `Agency Rep Sarah`) + spoken text + repeat audio button.
  - **Bottom-Center ONLY:** Semi-transparent pill input bar (`Say or type something...`, Mic button, Send button) + **`Notes`** button (synced with `notes.txt`) + **`Phone`** button (holdable Android 15 OS smartphone). During **any active phone call**, typing is disabled and a clear banner instructs the user to use **Voice Mode (Mic)** only.
- **Default Workspace Entry & Live 3D Screens:**
  - Player spawns **in the 3D workspace** (`1st View`) with **all laptop/PC screens powered OFF**.
  - Clicking the **3D Portable Laptop** wakes it up (`poweredOn = true`), and its 3D screen mirrors the live state (`Off` → `AD Sign-In` → `Windows 11 Desktop & top app`).

---

## 2. Full Event-Driven Storyline ("When A Happens → Do B")

### 2.1 Global Office Interactions (Both Roles)

| Trigger (When A Happens) | System & 3D World Action (Do B) |
| :--- | :--- |
| **App loads & user picks `Become a Sales` or `Become a Product Analyst`** | Spawn ONLY conditional NPCs for that role. Place player at `(0, 0, 2.55)` facing `-Z`. Set `pcPoweredOn = { desk: false, colleague: false }` and `laptopState = 'desk'`. |
| **User presses `V` or clicks `1st View` / `3rd View`** | Toggle camera between 1st-person eye height (`y = 1.52m`) and 3rd-person follow cam (`2.25m` behind animated 3D player avatar, which visibly holds the 3D laptop when `laptopState === 'carrying'`). |
| **User clicks 3D Handbook on desk** | Mark `handbookOpened = true`. Open handwritten `Caveat` checklist showing live tasks, `Password1: careersim2026`, `Password2: team2026`, `Agency: 555-0100`, and `Meeting: carry laptop -> left glass room -> plug HDMI`. |
| **User clicks 3D Portable Laptop (or Side PC)** | Opens full **Windows 11 Enterprise OS** with Active Directory domain sign-in (`CAREERSIM.CORP`), draggable/resizable/minimizable/maximizable windows, File Explorer (`This PC` with create/delete/restore + `client_requests.txt` & `notes.txt`), Notepad, Command Prompt (`whoami`, `ipconfig`, `net user`, `gpupdate`, `type`), Microsoft Edge, Microsoft Teams, Windows Settings (Wallpaper, Wi-Fi, VPN, AD, Laptop HDMI), Active Directory Users & Computers (`ADUC`), Calculator, Calendar, and role apps. |
| **User clicks `Carry Laptop` (in Windows taskbar/Settings)** | Close OS overlay, set `laptopState = 'carrying'`, hide 3D desk laptop, show carried laptop mesh on player avatar & subtle top-left carried-laptop chip. Clicking the 3D Desk Dock places it back on the desk. |
| **User walks into Left Glass Meeting Room (`X < -3.15`) & clicks 3D HDMI Cable on Conference Table (or `Plug into HDMI Cable` button)** | Plays physical plug-in click, sets `laptopState = 'meeting_table'`, snaps 3D laptop + plugged HDMI connector onto conference table, switches 3D HDMI hub LED to emerald, and flips the huge 3D wall screen from `HDMI 1 · NO SIGNAL` to live slides! Clicking `Unplug HDMI` lets the player carry the laptop back. |
| **User clicks 3D Desk Phone** | Opens realistic physical VoIP desk phone (**CAREERSIM IP-8840**) with backlit LCD, **pure manual number input + 3×4 DTMF keypad** (ZERO shortcut buttons!), Redial, Mute, Hold, Speaker, Call/End. |
| **User clicks 3D Smartphone on desk (or `Phone` button)** | Opens holdable **Android 15 OS Smartphone** with status bar, lock/home screen, 20-min Meeting Countdown widget, Phone dialer (voice-only calls), WhatsApp/Messages chats (`Manager Elena`, `Boss Richard`, `Sales Alex`, `Mom`), synced Keep Notes (`notes.txt`), Contacts, Clock + Stopwatch, Calculator, Chrome, and Settings (Dark Theme, Wi-Fi, 5G, Airplane Mode, DND). |
| **User places ANY phone call (Desk Phone or Android Phone)** | Disables bottom text input & Send button (`Voice Mode Only! Tap the mic button to speak`). |
| **User clicks `End Day` → confirms `Finalize Score`** | Shows warning: *"If you choose to finalize score, this session will end and you have to start a new simulation!"* Zero-activity strictly scores **`0 / 100`**. Returns 2 simple plain-English sentences each for Did Great, Improve, and Career Fit + `Retry` / `Try Other Role`. |

### 2.2 Role A: Sales Executive — 50-Number Funnel & Timeline

| Condition (When A Happens) | System & NPC Behavior (Do B) |
| :--- | :--- |
| **`t = 2s`** | **Manager Elena** walks to desk, welcomes intern in plain funny English, points to Handbook (`Password1`) and Batch 1 (`#01–#25`) on the laptop. |
| **Player calls Batch 1 (`#01–#25`, `555-0201`..`555-0225`) manually** | All 25 numbers are non-applicable: half are **silent dead lines** (`no_answer`), half give **funny instant rejections** (`rejected`) and hang up. |
| **Player dials Apex Agency (`555-0100`) & asks by VOICE for 25 more numbers** | **Agency Rep Sarah** laughs sympathetically and unlocks **Batch 2 (`#26–#50`, `555-0226`..`555-0250`)** in the laptop directory (`agencyDirectoryUnlocked = true`). |
| **Player calls Batch 2 (`22 dead + 3 real buyers` = 47 dead / 3 buyers total)** | **#29 (`555-0229`) Sweet Crumb Bakery (`Bakery Auntie Mei Lin`)** & **#37 (`555-0237`) Roast & Rush Cafe (`Cafe Owner Marcus`)**: If convinced nicely by voice, they agree to **walk into the 3D office** (`scheduleWalkIn`) and physically walk through Reception to the visitor chair (with dynamic wait-anger timers if ignored!).<br>**#44 (`555-0244`) TimberKing Furniture (`Furniture Boss Tan`)**: Does NOT walk in! Harshly gives his condo-lift sofa + delivery-slot demand directly on the phone: *"If you can do it, RM 5,000 is yours. Else you get absolutely zero!"* |
| **`t = 180s` (3m) & `t = 1200s` (20m) — Voluntary Meeting** | **Boss Richard** casually checks in at 3m. At `t = 1200s` (20m), **Boss Richard** & **Manager Elena** walk into the left glass Meeting Room and wait—the player is **NEVER forced or teleported**; they walk in with **W A S D** themselves, carry their laptop, plug into the HDMI cable, and pitch. |
| **`t = 1230s` (+30s late) & `t = 1275s` (+75s very late) while player is NOT in Meeting Room** | **Boss Richard physically storms out of the Meeting Room straight to the player's desk** and scolds them out loud (`late_for_meeting_scold` / `very_late_for_meeting_scold`) for keeping everyone waiting, demanding they grab their laptop and walk to the Meeting Room immediately! |

### 2.3 Role B: Product Analyst — `client_requests.txt` & Laptop Pitch Flow

| Condition (When A Happens) | System & NPC Behavior (Do B) |
| :--- | :--- |
| **`t = 2s` & `t = 20s`** | **Manager Elena** briefs the intern; **Sales Alex** walks over and explains he put all 3 funny customer requests inside **`client_requests.txt`** on the laptop. |
| **Player reads `client_requests.txt` & writes `notes.txt` / Product Plan** | Analyzes Bakery (100 customers right now, needs posters, ads, and a simple website to sell her bakery products, cat Mochi, RM 2,200), Cafe (needs shop Wi-Fi setup, network gear/routers setup, and cafe app setup, RM 5,000 / 6w), and Furniture (3m sofa stuck in condo lift, delivery time picker, RM 5,000 or zero!). |
| **`t = 1200s` (20m) — Voluntary Meeting + Late Scolding** | **Boss Richard** & **Manager Elena** take their seats in the left glass Meeting Room and wait (never forced). If the player stays at their desk past `1230s` / `1275s`, **Boss Richard storms out to their desk and scolds them out loud**! |
| **Player carries 3D Laptop -> Left Glass Meeting Room -> Plugs into HDMI Cable** | Live 3D wall display lights up with the student's slides; **Boss Richard** & **Manager Elena** ask plain, zero-jargon follow-up questions. |

---

## 3. Simple Everyday Talk Rules & Full Character Conversations (Zero Academic / Corporate Jargon)

### 3.1 Core Speech Rules (Mandatory for All AI Prompts + Post-Processing)
- **Reading & Speaking Level:** Every single spoken line (`spokenResponse`, phone rejections, walk-in chats, boss scolding, meeting Q&A, and 2-sentence grading feedback) MUST use **simple, everyday daily speech** (10–12 year old plain spoken English). If a shorter, simpler everyday word exists, ALWAYS use it.
- **Real Human Delivery:** Short 1–3 spoken sentences max, natural contractions (`I'm`, `don't`, `gonna`, `wanna`, `kinda`, `ya know`), light natural fillers (`uh`, `honestly`, `wait`, `hmm`, `lah`, `ah`), and NO obsession with stiff textbook grammar. Never output markdown, bullet lists, asterisks, or emojis in spoken text.
- **Role-Prefixed Character Names:** Always display **`Boss Richard`**, **`Manager Elena`**, **`Sales Alex`**, **`Bakery Auntie Mei Lin`**, **`Cafe Owner Marcus`**, **`Furniture Boss Tan`**, and **`Agency Rep Sarah`**.
- **Deterministic Post-Processing Guard (`simplifySpokenText`):** The backend runs `simplifySpokenText()` on **every** LLM `spokenResponse` (both `/api/npc/respond` and `/api/meeting/question`) and inside `clampToTwoSentences()` for `/api/evaluate`, guaranteeing zero academic or corporate jargon slips through even if the model drifts.

### 3.2 Banned Academic / Jargon Word → Simple Everyday Word Table

| Strictly Banned Word(s) | Required Simple Spoken Word | Strictly Banned Word(s) | Required Simple Spoken Word |
| :--- | :--- | :--- | :--- |
| `e-commerce` | `online shop` | `requirements` | `needs` |
| `POS` | `counter screen` | `specifications` | `details` |
| `optimize` | `make better` | `functionality` | `features` |
| `streamline` | `make easier` | `constraints` / `parameters` | `limits` |
| `leverage` / `utilize` | `use` | `criteria` | `rules` |
| `implement` | `set up` | `architecture` | `layout` |
| `integrate` / `integration` | `connect` / `hook-up` | `evaluate` / `verify` | `check` |
| `workflow` | `way of working` | `prioritize` | `do first` |
| `pipeline` | `list of buyers` | `facilitate` / `assist` | `help with` / `help` |
| `deliverables` | `stuff to finish` | `demonstrate` | `show` |
| `metrics` / `analytics` | `numbers` / `sales numbers` | `accommodate` | `fit` |
| `retention` | `keeping regulars` | `efficiency` | `speed` |
| `onboarding` | `getting started` | `comprehensive` | `full` |
| `throughput` | `speed` | `clarify` / `elaborate` | `make clear` / `say more` |
| `throttling` | `order limit` | `approximately` | `about` |
| `authentication` | `login` | `subsequently` | `then` |
| `webhook` | `instant alerts` | `furthermore` / `additionally` | `also` |
| `portal` | `website` | `moreover` | `plus` |
| `infrastructure` | `setup` | `however` | `but` |
| `scalability` / `scalable` | `room to grow` / `easy to grow` | `therefore` / `consequently` | `so` |
| `methodology` | `way` | `nevertheless` | `still` |
| `strategy` / `strategic` | `plan` | `regarding` / `concerning` | `about` |
| `synergy` | `teamwork` | `proceed` | `go ahead` |
| `stakeholders` | `people involved` | `initiate` / `commence` | `start` |
| `inventory` | `stock` / `what's left` | `finalize` | `wrap up` |
| `commuters` | `office workers` | `inquire` | `ask` |
| `synchronize` | `match up` | `ensure` | `make sure` |
| `automated` | `auto` | `obtain` | `get` |
| `concise` | `short` | `purchase` | `buy` |
| `feasible` | `doable` | `objective` | `goal` |
| `mitigate` | `cut down` | `rapport` | `good vibe` |

### 3.3 Full Character Conversation Reference (Plain Everyday Scripts)

| Character & Moment | Exact Plain-Talk Example Line |
| :--- | :--- |
| **`Manager Elena` (Sales Day-1 Hello)** | *"Hey! I'm Manager Elena—glad you made it in. Check the little notebook on your desk for your laptop password—there's 25 phone numbers waiting inside. If none of them bite, call Apex Agency at 555-0100 by voice and ask for 25 more numbers! And don't be late for our 20-minute meeting in the left glass room or Boss Richard will come scold you!"* |
| **`Manager Elena` (Analyst Day-1 Hello)** | *"Hey, welcome! I'm Manager Elena. Open the notebook on your desk for your laptop password. Inside your laptop there's a file called client_requests.txt with three wild shop owners—read it, jot down a simple plan in notes.txt, and bring your laptop to the left glass meeting room in 20 minutes so Boss Richard doesn't scold you!"* |
| **`Sales Alex` (Analyst Handoff)** | *"Yo, I'm Sales Alex—I dumped all three wild shop requests into client_requests.txt on your laptop! There's a bakery auntie with 100 customers who wants posters, ads, and a selling website, a cafe guy whose Wi-Fi and network boxes keep dying, and a scary RM 5,000 furniture boss. Write your plan in notes.txt and plug your laptop into the meeting room HDMI cable!"* |
| **`Boss Richard` (Casual Desk Check-In)** | *"Hey, quick check—how's that coffee shop guy looking? Anyone actually keen to buy?"* *(NEVER reads private screen or says "You still have not done X"!)* |
| **`Boss Richard` (Late for Meeting Scold #1 at `1230s`)** | *"Hey!! Hello?! You know what time it is?! The meeting already started and Manager Elena and I are sitting in the glass room waiting for you! Grab your laptop right now, walk over there, and plug into the HDMI cable—don't keep us waiting!"* |
| **`Boss Richard` (Very Late Scold #2 at `1275s`)** | *"Seriously?! I already called you! Pick up your laptop and get into the left glass room NOW, or we're wrapping this up without your pitch!"* |
| **`Agency Rep Sarah` (`555-0100` Voice Call)** | **Pickup:** *"Apex Agency, Sarah speaking—who's calling?"* → **After asking for 25 more numbers:** *"Haha yeah, Batch 1 was rough right? Sending you 25 fresh numbers right now—check your laptop!"* |
| **`Bakery Auntie Mei Lin` (`#29 · 555-0229`, 100 Customers)** | **Phone:** *"Hello? Sweet Crumb Bakery! Wait, if you're ordering durian puffs we sold out until 3pm ah—who's this?"* → **Convinced:** *"Wah, really can help me make posters, ads, and an easy selling website? Right now I got about 100 customers only—okay lah, you sound nice, I'm walking over to your office right now!"* → **Waiting Too Long (`>= 18s`):** *"Uh, excuse me? Hello? You very busy right now ah? My durian puffs getting warm already leh..."* |
| **`Cafe Owner Marcus` (`#37 · 555-0237`, Wi-Fi/Network/App)** | **Phone:** *"Roast and Rush! Look, I drank six coffees and my shop Wi-Fi just died again—you got ten seconds, what's up?"* → **Convinced:** *"Okay, I like that you don't waste my time! If you can fix my Wi-Fi, network boxes, and cafe app—hold on, I'm jogging over to your office right now for five minutes!"* → **Waiting Too Long (`>= 16s`):** *"Hey—seriously?! I ran all the way over here and you're ignoring me? My cafe Wi-Fi is down and people with laptops are glaring at my staff!"* |
| **`Furniture Boss Tan` (`#44 · 555-0244`, Phone ONLY)** | *"Listen properly, I'm not saying this twice! People keep buying 3-meter sofas that can't fit in their condo lift and yelling at my lorry drivers! Make me a dead-simple site that checks room and lift size before they pay, plus delivery time picking. If you can do it right, RM 5,000 is yours. Else you get absolutely ZERO—not even one sen!"* |
| **47 Non-Applicable Numbers (`Batch 1 + 22 in Batch 2`)** | Half = dead silence (`... Nobody is talking at all`). Half = funny 1-line rejections: *"Hello? Wrong number bro, I sell fishballs, not websites! Bye!"*, *"Aiyo, I am frying noodles right now, if I talk to you my pan will catch fire!"*, *"Sorry bro, my wife holds all the money and she already said NO!"* |
| **Meeting Room Plain-Talk Q&A (`Boss Richard` / `Manager Elena`)** | *"Wait—how do we keep Marcus's customer Wi-Fi from slowing down his staff counter screen?"* / *"Okay, Auntie Mei Lin has 100 customers right now—how will your posters, ads, and website bring in new buyers?"* |

---

## 4. Exhaustive 3D Asset Inventory (Key Desk & Meeting Room Interactive Props)

**Global Coordinate Standard:** `glTF 2.0 (.glb)`, Draco mesh compression, **Y-Up**, `1.0 unit = 1.0 meter`, floor at `Y = 0.0`, ceiling at `Y = 3.6m`, footprint `X: -10..+10`, `Z: -9..+9`.

### 4.1 Architecture & Room Shell

| Asset | Style & Material Finish | Dimensions (W × H × D) | Exact World Position | Notes / Interactivity |
| :--- | :--- | :--- | :--- | :--- |
| **Main Oak Floor & Carpets** | Scandinavian pale oak planks + slate Meeting carpet (`-6.3, 0.012, -5.0`) + charcoal Boss carpet (`6.35, 0.012, -5.15`) + oatmeal desk rug (`0, 0.01, 1.3`) | `20.0 × 0.01 × 18.0m` | `(0, 0, 0)` | Continuous base floor plane |
| **Perimeter Walls, Wood Slats, West Windows & Glass Partitions** | Matte plaster `#f1eee9`, 16 east oak slats, west daylight mullions, frameless NE Boss & NW Meeting glass partitions with `1.24m` open doors | Ceiling `3.6m` | `X = ±9.9, Z = ±8.9` | Meeting door triggers room entry at `X < -3.15` |

### 4.2 Player Main Desk & Meeting Room Interactive Props

| Asset | Style & Material Finish | Dimensions | World Pos | Interactive? |
| :--- | :--- | :--- | :--- | :--- |
| **Player Desk Table + Drawer Pedestal + Wool Mat** | Dark American walnut slab + charcoal steel legs + 3-drawer pedestal + charcoal felt mat | `2.05 × 0.74 × 0.92m` | `(0, 0, 1.35)` | Collision AABB |
| **Portable Work Laptop (`deskLaptopGroup`) + USB-C Dock** | Brushed silver aluminum clamshell (`0.46 × 0.31m`), recessed dark keyboard, separate `mesh_monitor_screen` UV plane + static desk dock | `0.46 × 0.30 × 0.31m` | `(-0.18, 0.78, 1.41)` | **YES (`pc_desk` & `desk_dock`)** — Starts OFF; can be picked up (`carrying`) and placed back on desk dock! |
| **Holdable 3D Android Smartphone (`mobilePhoneGroup`)** | Matte black rounded slab with soft sky-blue illuminated display resting on desk | `0.082 × 0.01 × 0.165m` | `(0.28, 0.78, 1.60)` | **YES (`mobile_phone`)** — Opens holdable Android 15 OS overlay! |
| **Desk VoIP Telephone (`CAREERSIM IP-8840`)** | Matte charcoal business desk phone, backlit LCD, green/amber status LED, **liftable `pivot_handset`** | `0.24 × 0.065 × 0.22m` | `(0.56, 0.77, 1.43)` | **YES (`phone`)** — Pure manual dialpad (no shortcuts); handset lifts on call! |
| **Articulated Brass Desk Lamp** | Charcoal base/cone shade + brushed brass two-segment arm + warm bulb (`PointLight`) | Base `Ø0.18m`, H `0.45m` | `(-0.76, 0.77, 1.13)` | Static hero prop |
| **Meeting Room Table HDMI Hub + Clickable Loose HDMI Cable (`meetingHdmiLooseGroup`)** | Conference table port box with color-coded LED (amber idle / sky carrying / emerald connected) + loose black cord & silver HDMI plug tip | `0.22 × 0.022 × 0.14m` hub + `0.34m` cord | `(-6.06, 0.80, -4.86)` | **YES (`meeting_hdmi`)** — Click while carrying laptop to snap 3D laptop & plugged HDMI cord onto conference table and drive the 4K wall screen! |
| **Meeting Room 4K Wall Presentation Screen** | Matte dark bezel + `1024×576` live CanvasTexture plane | `3.38 × 1.94 × 0.08m` | `(-6.3, 2.02, -8.72)` | Shows `HDMI 1 · NO SIGNAL` until laptop is plugged into HDMI cable! |
| **CareerSim Desk Handbook** | Warm terracotta hardcover notebook (`#b45309`), cream page block (`#fbf7ee`), brushed brass clasp band | `0.22 × 0.028 × 0.29m` | `(-0.56, 0.775, 1.51)`, rot `0.18 rad` | **YES (`handbook`)** — Hover highlight; opens handwritten task & password notebook |
| **Brass Pen** | Sleek brushed brass rollerball pen resting beside Handbook | `Ø0.012 × 0.16m` | `(-0.40, 0.79, 1.53)` | Static |
| **Ceramic Coffee Mug + Coffee** | Matte off-white stoneware mug (`#f3f1ec`) filled with glossy dark espresso (`#3b2214`, `roughness 0.2`) | `Ø0.088 × 0.095m` | `(0.36, 0.818, 1.57)` | Static |
| **Color-Coded Folders Stack** | 3 slightly fanned cardboard project folders: Terracotta Red (`#b94a3e`), Ochre Amber (`#d4963b`), Slate Teal (`#3b6978`) | `0.26 × 0.018 × 0.32m` each | `(0.75, 0.78..0.82, 1.11)` | Static |
| **Mini Desk Succulent Pot** | Small white ceramic planter pot + low-poly matte-green succulent rosette (`#3b6b46`) | `Ø0.096 × 0.12m` | `(-0.78, 0.81, 1.57)` | Static |
| **Visitor Chair** | Slate-blue fabric swivel office chair (`#3b4859`) with 5-star matte-black caster base & armrests | Seat `0.50 × 0.48m` at `y = 0.46m` | `(0.15, 0, -0.05)` facing `+Z` | Walk-In customers sit here |

### 4.3 Boss Corner Office, Meeting Room, Reception & Side Coworker Zone

| Asset | Style & Material Finish | Dimensions | Exact World Position | Notes / Interactivity |
| :--- | :--- | :--- | :--- | :--- |
| **Boss Executive L-Desk** | Heavy dark walnut slab + side return + charcoal panel legs | Main `2.4 × 0.75 × 1.05m`, Return `0.85 × 0.74 × 1.35m` | `(6.2, 0, -5.2)` | Collision AABB |
| **Boss Silver Laptop** | Brushed aluminum ultrabook open on executive desk | `0.36 × 0.23 × 0.25m` | `(6.0, 0.795, -5.15)` | Static |
| **Boss Executive Chair + 2 Guest Chairs** | High-back dark espresso leather swivel chair (`#241d19`, `roughness 0.42`) + 2 slate fabric guest chairs | High-back `H = 1.16m` | Boss `(6.2, -6.3)`, Guests `(5.4, -3.9)` & `(7.0, -3.9)` | Boss sits at `(6.2, -6.3)` |
| **Stocked Executive Bookshelf** | Tall 4-tier dark walnut bookcase (`#6b4b32`) with dark charcoal backing & 44 multi-colored hardcover books | `2.6 × 2.35 × 0.42m` | `(6.4, 0, -8.45)` flush to North wall | Static backdrop prop |
| **Meeting Conference Table** | Large dark walnut conference table on dual cylindrical charcoal metal pedestals | `3.4 × 0.75 × 1.38m` | `(-6.3, 0, -5.1)` | Collision AABB |
| **Conference Table Carafe & Notepads** | Brushed stainless water carafe + 2 ceramic-white meeting pads | Carafe `Ø0.14 × 0.24m`, Pads `0.24 × 0.30m` | Center `(-6.3, 0.91, -5.1)` & flanks | Static |
| **4 Conference Chairs** | 1 executive leather chair (Boss) + 3 slate fabric chairs | Standard office swivel (`y = 0.46m` seat) | Far side `(-7.6, -5.85)` & `(-5.0, -5.85)`; Near side `(-7.6, -4.25)` & `(-5.0, -4.25)` | Boss & Manager sit on far side facing presenter |
| **Live 3D Presentation Wall Screen** | Wide charcoal aluminum bezel + **planar `16:9` `mesh_slide_canvas`** (`1024×576` live `CanvasTexture`, `emissiveIntensity <= 0.16`) | `3.38 × 1.94 × 0.08m` | `(-6.3, 2.02, -8.72)` on North wall | Updates live on every slide edit & navigation |
| **Meeting Room Credenza** | Low walnut storage sideboard along west window wall | `0.55 × 0.78 × 2.2m` | `(-9.4, 0.39, -5.1)` | Static |
| **Reception Counter Desk** | Light oak vertical front (`#b68d63`) + white ceramic raised transaction top (`#f3f1ec`) | `2.1 × 1.05 × 0.68m` | `(-1.35, 0, -6.7)` | Collision AABB |
| **`CAREERSIM` Illuminated Wall Sign** | Deep slate-navy plaque (`#1c2430`) with brushed brass border (`#d4a359`) & bold white `CAREERSIM` lettering | `2.1 × 0.52 × 0.06m` | `(-1.35, 2.25, -8.74)` | Brand focal anchor |
| **Side Coworker Desk + Chair** | Light oak desk (`1.6 × 0.74 × 0.80m`) + dark steel legs + slate fabric swivel chair | `1.6 × 0.74 × 0.80m` | Desk `(4.6, 0, 1.6)`, Chair `(4.6, 0, 2.35)` | Collision AABB |
| **Side Coworker PC (`pc_colleague`)** | Monitor + brushed stand + keyboard + **separate live `mesh_monitor_screen` UV plane** | `0.58 × 0.35m` screen | `(4.6, 1.05, 1.35)` | **YES (`pc_colleague`)** — Starts OFF; unlocks with `Password2` (`team2026`) |
| **Left Filing Credenza** | Light oak horizontal office storage cabinet | `0.56 × 0.82 × 2.4m` | `(-6.4, 0.41, 1.5)` | Static |
| **Office Water Cooler + Jug** | Matte white ceramic dispenser body + translucent sky-blue polycarbonate water bottle (`#7dd3fc`, `opacity 0.55`) | `0.36 × 1.40 × 0.36m` | `(2.55, 0, -1.3)` | Static |
| **3 Framed Geometric Wall Art Prints** | Matte dark frames (`1.18 × 0.90m`) with mid-century minimalist geometric art canvases (3 variants) | `1.18 × 0.90 × 0.045m` each | East `(9.72, 1.95, -5.2)`, North `(2.0, 2.05, -8.74)`, West `(-9.72, 1.95, -6.9)` | Static decor |
| **6 Large Potted Indoor Plants** | Tapered matte white ceramic floor pots (`Ø0.48 × 0.44m`), dark soil disc, wooden trunk stem, 9 layered tropical green leaves (`#3b6b46`) — **use `InstancedMesh`** | Height `~1.35m` (scaled `0.9–1.15×`) | `(2.35, -8.15)`, `(-2.45, -8.15)`, `(-2.45, -1.15)`, `(8.8, -2.5)`, `(-8.8, -8.0)`, `(3.4, 2.2)` | Static architectural greenery |

### 4.4 6 Rigged 3D Human Characters

All 6 characters: `10k–18k tris`, origin `(0, 0, 0)` at feet, facing `+Z`, humanoid Mixamo/glTF bone map, `Head` bone free for runtime player-tracking (`±0.65 rad`), `jawOpen` blendshape (or `Jaw` bone) for speech sync, and embedded clips: `Idle_Stand`, `Idle_Sit` (`0.46m` seat height), `Walk` (`1.38 m/s` root-zeroed), `Talk_Gesture`, `Nod`, `CrossArms`.

1. **`char_boss.glb` (Richard Sterling):** `1.82m`, dark charcoal tailored suit, white shirt, burgundy tie, executive swept hair. Spawns in both roles.
2. **`char_manager.glb` (Elena Brooks):** `1.68m`, slate-blue smart-casual blazer, cream blouse, bob haircut. Spawns in both roles.
3. **`char_customer_craft.glb` (Mei Lin):** `1.64m`, warm terracotta cardigan, artisan apron, neat hair bun. **Sales ONLY (`null` in Analyst).**
4. **`char_customer_cafe.glb` (Marcus Vance):** `1.78m`, forest-green modern jacket, dark tee, sharp quiff hair. **Sales ONLY (`null` in Analyst).**
5. **`char_sales_colleague.glb` (Alex Rivera):** `1.74m`, slate-blue shirt, office lanyard badge, clipboard/tablet attached to right hand. **Analyst ONLY (`null` in Sales).**
6. **`char_player_avatar.glb` (Student Intern):** `1.74m`, navy smart-casual cardigan/trousers, no clipboard. Visible ONLY in `3rd View` (hidden in `1st View` and close-up `pc`/`phone` views).

---

## 5. Backend & Swappable AI Brain Architecture

### 5.1 Swappable `AIBrainProvider` Interface
Keep all LLM logic behind one server-side interface (`server.ts` / backend microservice) so your team can swap Gemini for OpenAI, Claude, vLLM, or custom agent graphs with zero frontend edits:
- `POST /api/npc/respond` — Accepts `{ characterId, userMessage, triggerEvent, visitorWaitSeconds, memory }`. Returns strict JSON `{ spokenResponse, action, emotion, unlockDirectory?, leadOutcome? }`.
- `POST /api/meeting/question` — Accepts `{ speaker, studentPitchText, currentSlideIndex, memory }`. Returns strict JSON `NpcResponsePayload`.
- `POST /api/evaluate` — Accepts `{ memory }`. Runs deterministic zero-activity gate + activity ceiling before/after LLM grading. Returns `{ overallScore, breakdown, whatYouDidGreat, whatToImprove, careerFitRole, careerFitExplanation }`.

### 5.2 Deterministic Anti-Inflation Scoring Pipeline
1. **Zero-Activity Hard Gate:** Compute `computeActivityMetrics(memory)` from concrete student actions (student dialogue turns, PC notes `>= 12` chars, CRM entries / Tech Spec fields / custom slides, agency unlock, leads called, meeting pitch words). If `hasAnyActivity === false`, **bypass LLM** and return **`0 / 100`** with `0` on all 4 breakdown bars.
2. **Activity Ceiling:** Cap `overallScore` and all 4 subscores to the deterministic `maxAllowedScore` earned by completed steps so prompt injection or LLM generosity can never inflate an empty/partial run.
3. **Strict 2-Sentence Clamp:** Post-process `whatYouDidGreat`, `whatToImprove`, and `careerFitExplanation` with `clampToTwoSentences()` so every feedback card is guaranteed simple and exactly 2 sentences.

### 5.3 Resilience & Performance Budgets
- **Model Failover:** Retry transient `429`/`503` responses once (`450ms` backoff), then fall back to a secondary fast model automatically.
- **Rendering Budget:** `<= 120,000` visible triangles, `<= 85` draw calls, max **1** real-time shadow-casting `DirectionalLight`, `ACESFilmicToneMapping`, `RoomEnvironment`/HDRI IBL, **zero `backdrop-filter: blur()`** over the WebGL canvas, and full GPU disposal on unmount.

---

## 6. QA & Automated Test Plan

1. **Unit Tests (`node:test` / Vitest):**
   - Role roster gating (`sales` vs `analyst` character spawning).
   - Zero-activity strictly scores `0 / 100` across overall + all 4 breakdown bars.
   - Activity ceiling enforcement + 2-sentence clamping across all 3 feedback fields.
   - WASD collision AABBs (walls, desks, glass partitions) + Meeting Room doorway pass-through (`inMeetingRoom` flip at `X < -3.15`).
   - Deterministic Agency unlock intent detection + live slide deck generation.
   - Plain-speech sanitizer (`simplifySpokenText`) strips markdown and replaces academic/corporate jargon (`optimize`, `e-commerce`, `workflow`, `POS`, `utilize`, `requirements`, `however`, etc.) with simple everyday words.
2. **Backend Contract & Persona Tests:**
   - Validate strict JSON schema output on all 3 endpoints; verify zero markdown/emojis and zero banned academic/jargon words in `spokenResponse`.
   - Verify `visitorWaitSeconds >= 18` triggers `emotion: "impatient"` & annoyed human response for walk-in visitors.
   - Verify Boss desk check-in NEVER says `"You still have not done..."` or recites private UI checklists, and verify `late_for_meeting_scold` triggers Boss Richard physically walking out to scold a late player.
   - Mock `503` on primary model and verify clean failover to secondary model.
3. **3D Asset QA:**
   - Khronos glTF Validator (`0` errors), exact meter scale & `Y = 0` grounding, upright UVs on `mesh_monitor_screen` and `mesh_slide_canvas`, smooth `0.25s` animation crossfades, zero GPU memory leaks across 5 role resets.
4. **Playwright E2E Verification (`1440×900`):**
   - Workspace boots with **PC screen OFF**, minimal top bar (`1st View` + `End Day` ONLY), semi-transparent bottom input bar (`input + mic + send`) + `Notes` button ONLY, and `0` console errors.
   - Live captions render natural human speech for Elena & visitors.
   - Clicking 3D Handbook opens handwritten task checklist + passwords; clicking 3D PC wakes monitor, unlocks Windows 11 OS, and mirrors the exact active window (`Notepad — notes.txt`, `This PC`, `Command Prompt`) live onto the 3D desk monitor when closed.
   - Typing into bottom `Notes` drawer reflects immediately in Windows PC `Notepad` (`notes.txt`) and vice versa.
   - `End Day` shows exact finalize warning -> idle session scores **`0 / 100`** -> `Retry` resets cleanly.
