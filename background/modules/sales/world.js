// 3D side of the sales module. Uses ONLY the public environment API, so the
// shared office stays career-neutral. Gives the world visible feedback
// (Norman: feedback + mapping): the pipeline board mirrors the CRM, the phone
// rings, the customer physically arrives, slides appear on the real screen.
import * as THREE from 'three';
import * as S from './scenario.js';

const PROPS = {
  salesSamples: { file: 'models/sales/product_samples.glb', source: 'tools/blender/sales_props.py', placeholder: 'documents', collider: false },
  dealBell: { file: 'models/sales/deal_bell.glb', source: 'tools/blender/sales_props.py', placeholder: 'telephone', collider: false, maxMetalness: null, fit: { scale: 1.6 } }, // slightly oversized: it is the goal of the last step
  contractFolder: { file: 'models/sales/contract_folder.glb', source: 'tools/blender/sales_props.py', placeholder: 'documents', collider: false },
  brochureStand: { file: 'models/sales/brochure_stand.glb', source: 'tools/blender/sales_props.py', placeholder: 'documents', collider: false },
};

// Hotspot labels as a salesperson would name them (match the real world).
const LABELS = {
  'computer-1': { label: 'CRM', prompt: 'Open the CRM' },
  'telephone-1': { label: 'Desk phone', prompt: 'Use the desk phone' },
  'planning-board': { label: 'Sales pipeline board', prompt: 'Work at the pipeline board' },
  'presentation-screen': { label: 'Meeting screen', prompt: 'Present on the screen' },
  'meeting-table': { label: 'Meeting table', prompt: 'Join the meeting' },
  'documents-desk': { label: 'Sales playbook', prompt: 'Read the sales playbook' },
  'documents-manager': { label: 'Discount policy', prompt: 'Read the discount policy' },
  'documents-meeting': { label: 'Meeting agenda', prompt: 'Read the agenda' },
  reception: { label: 'Reception', prompt: 'Talk to reception' },
};

const HAFIZ_START = [9.6, 6.5];
const HAFIZ_PATH = [[6.0, 2.0], [4.0, -2.6], [-6.1, -2.6], [-6.1, -4.4], [-7.0, -5.2]];
const HAFIZ_EXIT = [[-6.1, -4.4], [-6.1, -2.6], [4.0, -2.6], [6.0, 2.0], [10.5, 9.4]];

export function createSalesWorld(office, { sound }) {
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1280; boardCanvas.height = 600;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 4;
  const slideCanvas = document.createElement('canvas');
  slideCanvas.width = 1280; slideCanvas.height = 720;
  const slideTex = new THREE.CanvasTexture(slideCanvas);
  slideTex.colorSpace = THREE.SRGBColorSpace;
  let answered = false, ringing = false, ringTimer = null, phoneObj = null, bellObj = null;
  let customer = 'away'; // away | reception | walking | seated | leaving | gone

  async function setup() {
    for (const [id, { name, role }] of Object.entries(S.cast)) office.setNpcInfo(id, { name, role });
    for (const [id, patch] of Object.entries(LABELS)) office.updateInteraction(id, patch);
    for (const [id, entry] of Object.entries(PROPS)) office.registerAsset(id, entry);
    await Promise.all([
      office.addObject({ id: 'sales-brochures', asset: 'brochureStand', position: [9.25, 1.09, 5.62], rotationY: 0 }),
      office.addObject({ id: 'sales-bell', asset: 'dealBell', position: [-3.2, 0.98, -9.62], rotationY: 0,
        interactions: [{ id: 'deal-bell', type: 'bell', label: 'Deal bell', prompt: 'Ring the deal bell', offset: [0, 0.1, 0], radius: 1.9 }] }),
    ]);
    // Replace the generic board content with our live pipeline.
    const board = office.getObject('planning-board');
    board?.traverse(o => { if (['note', 'divider', 'boardHeader'].includes(o.name)) o.visible = false; });
    office.setSurface('planning-board', 'board', boardTex);
    office.setSurface('presentation-screen', 'screen', slideTex);
    phoneObj = office.getObject('workstation-1-phone');
    bellObj = office.getObject('sales-bell');
    drawSlide('cover');
    office.refreshShadows();
  }

  // ── Pipeline board (same stages + colours as the CRM: one conceptual model)
  function drawBoard(state) {
    const c = boardCanvas.getContext('2d');
    const W = boardCanvas.width, H = boardCanvas.height;
    c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#23443f'; c.font = '700 40px "Segoe UI", system-ui'; c.textAlign = 'left';
    c.fillText('SALES PIPELINE · Merchant Partnerships', 32, 56);
    const cols = S.pipelineStages, cw = (W - 64) / cols.length;
    const kopiStage = dealStage(state);
    cols.forEach((col, i) => {
      const x = 32 + i * cw;
      c.fillStyle = i % 2 ? '#f0f3ef' : '#e8eee9'; c.fillRect(x + 4, 80, cw - 8, H - 100);
      c.fillStyle = '#41524f'; c.font = '600 28px "Segoe UI", system-ui'; c.fillText(col.toUpperCase(), x + 18, 120);
      const deals = S.otherDeals.filter(d => d.stage === col);
      if (kopiStage === col) deals.unshift({ name: 'Kopi Kita Roasters', value: 'RM 581/mo', mine: true });
      deals.forEach((d, j) => {
        const y = 145 + j * 108;
        c.fillStyle = d.mine ? '#f6d36b' : ['#cfe6df', '#e6dcf3', '#f3dccf'][j % 3];
        c.fillRect(x + 16, y, cw - 32, 92);
        if (d.mine) { c.strokeStyle = '#c0392b'; c.lineWidth = 5; c.strokeRect(x + 16, y, cw - 32, 92); }
        c.fillStyle = '#1f2b2a'; c.font = `${d.mine ? 700 : 600} 25px "Segoe UI", system-ui`; c.fillText(d.name, x + 28, y + 38, cw - 56);
        c.font = '400 22px "Segoe UI", system-ui'; c.fillStyle = '#41524f'; c.fillText(d.mine ? 'YOU · ' + d.value : d.value, x + 28, y + 72, cw - 56);
      });
    });
    boardTex.needsUpdate = true;
  }

  function drawSlide(kind, state) {
    const c = slideCanvas.getContext('2d');
    const W = slideCanvas.width, H = slideCanvas.height;
    const bg = { cover: '#23443f', problem: '#2c5852', history: '#3b4a5a', features: '#4a3b5a', numbers: '#2c5852', offer: '#2f6f62', won: '#2f8f7a' }[kind] || '#23443f';
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(0, H - 80, W, 80);
    c.fillStyle = '#d6c79f'; c.font = '600 30px "Segoe UI", system-ui'; c.textAlign = 'left';
    c.fillText('BeliFlow × Kopi Kita Roasters', 60, H - 30);
    c.fillStyle = '#ffffff';
    const title = (t) => { c.font = '700 64px "Segoe UI", system-ui'; c.fillText(t, 60, 120, W - 120); };
    const bullets = (arr, y0 = 220) => { c.font = '400 40px "Segoe UI", system-ui'; arr.forEach((b, i) => c.fillText('•  ' + b, 80, y0 + i * 72, W - 160)); };
    const gmv = S.customerNumbers.orders * S.customerNumbers.aov;
    if (kind === 'cover') { title('Sell more. Ship faster.'); bullets(['A proposal for Kopi Kita Roasters', 'Prepared by: Junior Account Executive']); }
    if (kind === 'problem') { title('What you told us'); bullets(['Orders get lost between WhatsApp chats', 'KL / Penang delivery takes 5–6 days', 'Fixed fees must stay under ~RM200 / month', 'Goal: live before 11.11']); }
    if (kind === 'history') { title('About BeliFlow'); bullets(['Founded in Kuala Lumpur', 'Award-winning marketplace', '…and many more milestones']); }
    if (kind === 'features') { title('40 platform features'); c.font = '400 26px "Segoe UI", system-ui'; for (let i = 0; i < 40; i++) c.fillText('Feature ' + (i + 1), 80 + (i % 4) * 280, 200 + Math.floor(i / 4) * 38); }
    if (kind === 'numbers') {
      title('Your numbers, three plans');
      S.plans.forEach((p, i) => {
        const total = Math.round(p.fixed + p.commission * gmv);
        const x = 80 + i * 380, best = p.id === S.correctPlan;
        c.fillStyle = best ? '#f6d36b' : 'rgba(255,255,255,0.12)'; c.fillRect(x, 190, 340, 300);
        c.fillStyle = best ? '#1f2b2a' : '#ffffff';
        c.font = '700 44px "Segoe UI", system-ui'; c.fillText(p.name, x + 24, 250);
        c.font = '400 30px "Segoe UI", system-ui'; c.fillText(`RM${p.fixed} + ${Math.round(p.commission * 100)}%`, x + 24, 305);
        c.font = '700 52px "Segoe UI", system-ui'; c.fillText(`RM${total}`, x + 24, 390);
        c.font = '400 26px "Segoe UI", system-ui'; c.fillText(p.fulfilment ? '1–2 day KL delivery' : 'No fulfilment', x + 24, 450);
      });
      c.fillStyle = '#ffffff'; c.font = '400 30px "Segoe UI", system-ui'; c.fillText(`Based on ${S.customerNumbers.orders} orders × RM${S.customerNumbers.aov} per month`, 80, 560);
    }
    if (kind === 'offer') { title('Our offer'); const d = state?.discount; bullets(['Growth plan · BeliFlow Fulfilment', d ? `${d.pct}% off the monthly fee for ${d.months} months` : 'Introductory discount', 'Free listing setup — live before 11.11']); }
    if (kind === 'won') { title('Welcome to BeliFlow, Kopi Kita! ☕'); bullets(['Onboarding with Arun starts tomorrow', 'Target go-live: before 11.11']); }
    slideTex.needsUpdate = true;
  }

  function dealStage(state) {
    if (state.handoff) return 'Closed won';
    if (state.objection) return 'Negotiation';
    if (state.plan) return 'Proposal';
    if (state.bant?.ready) return 'Qualified';
    return 'Lead';
  }

  // ── Ringing phone: visual shake + optional ring tone, until answered.
  function setRinging(on) {
    if (on === ringing) return;
    ringing = on;
    clearInterval(ringTimer);
    if (on) {
      let tick = 0;
      ringTimer = setInterval(() => {
        tick++;
        if (tick % 8 === 1) sound.ring();
      }, 250);
    }
  }

  function customerArrives() {
    if (customer !== 'away') return;
    customer = 'reception';
    office.addNpc({ id: S.customer.id, name: S.customer.name, role: S.customer.role, position: [HAFIZ_START[0], 0, HAFIZ_START[1]], rotationY: 200, color: '#8a5a32',
      interaction: { id: 'customer-hafiz', type: 'npc', label: S.customer.name, radius: 1.8 } });
  }

  async function customerToMeetingRoom() {
    customerArrives();
    if (customer !== 'reception') return;
    customer = 'walking';
    office.addObject({ id: 'sales-samples', asset: 'salesSamples', position: [-7.9, 0.76, -6.35], rotationY: -10 }).catch(() => {});
    await office.moveNpc(S.customer.id, HAFIZ_PATH, { speed: 1.35, rotationY: -90 });
    customer = 'seated';
  }

  function customerSeatedNow() {
    customerArrives();
    if (customer === 'seated') return;
    office.placeNpc(S.customer.id, HAFIZ_PATH.at(-1), -90);
    if (!office.getObject('sales-samples')) office.addObject({ id: 'sales-samples', asset: 'salesSamples', position: [-7.9, 0.76, -6.35], rotationY: -10 }).catch(() => {});
    customer = 'seated';
  }

  async function customerLeaves() {
    if (customer === 'away' || customer === 'gone' || customer === 'leaving') return;
    customer = 'leaving';
    await office.moveNpc(S.customer.id, HAFIZ_EXIT, { speed: 1.5 });
    office.removeNpc(S.customer.id);
    customer = 'gone';
  }

  async function showContract() {
    if (!office.getObject('sales-contract')) await office.addObject({ id: 'sales-contract', asset: 'contractFolder', position: [-8.7, 0.76, -6.4], rotationY: 15 }).catch(() => {});
  }

  function ringBell() {
    sound.bell();
    if (!bellObj) return;
    const start = performance.now();
    const base = bellObj.position.y;
    const anim = (now) => {
      const t = (now - start) / 600;
      bellObj.position.y = base + Math.max(0, Math.sin(t * Math.PI)) * 0.03;
      bellObj.rotation.z = Math.sin(t * 20) * 0.08 * (1 - Math.min(t, 1));
      if (t < 1) requestAnimationFrame(anim); else { bellObj.position.y = base; bellObj.rotation.z = 0; }
    };
    requestAnimationFrame(anim);
  }

  // Phone shake is driven from the module's frame loop.
  function tick(now) {
    if (phoneObj) phoneObj.rotation.z = ringing ? Math.sin(now / 30) * 0.12 * (Math.floor(now / 1000) % 2) : 0;
  }

  /** Sync the world with mission state (idempotent). */
  function sync(state) {
    drawBoard(state);
    setRinging(state.stage === 'call' && !answered && state.call.choices.length === 0);
    const st = state.stage;
    if (st === 'arrival') customerArrives();
    if ((st === 'meeting' || st === 'approval') && customer !== 'walking') customerSeatedNow();
    if (['handoff', 'celebrate', 'debrief'].includes(st) && customer !== 'away') customerLeaves();
    if (state.objection || state.stage === 'approval') showContract();
  }

  return { setup, sync, drawSlide, dealStage, answerPhone() { answered = true; setRinging(false); }, isAnswered: () => answered, customerToMeetingRoom, ringBell, tick, customerState: () => customer };
}

// ── Sound: tiny Web Audio synth (no audio files). Muted state is remembered.
export function createSound() {
  let ctx = null;
  let muted = localStorage.getItem('careersim.sound') === 'off';
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, start, dur, type = 'sine', gain = 0.08) {
    if (muted) return;
    const a = ac();
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, a.currentTime + start);
    g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
    o.connect(g).connect(a.destination);
    o.start(a.currentTime + start); o.stop(a.currentTime + start + dur + 0.05);
  }
  return {
    get muted() { return muted; },
    setMuted(v) { muted = v; localStorage.setItem('careersim.sound', v ? 'off' : 'on'); },
    ring() { for (let i = 0; i < 2; i++) { tone(440, i * 0.5, 0.4, 'sine', 0.05); tone(480, i * 0.5, 0.4, 'sine', 0.05); } },
    bell() { [1318, 2637, 3951].forEach((f, i) => tone(f, 0, 1.6 - i * 0.4, 'sine', 0.12 / (i + 1))); },
    success() { tone(660, 0, 0.15, 'triangle', 0.06); tone(880, 0.12, 0.25, 'triangle', 0.06); },
    coach() { tone(520, 0, 0.18, 'sine', 0.04); },
    click() { tone(1200, 0, 0.04, 'square', 0.015); },
  };
}
