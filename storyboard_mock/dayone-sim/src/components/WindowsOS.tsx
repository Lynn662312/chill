import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calculator as CalcIcon,
  Calendar as CalendarIcon,
  CheckCircle2,
  ClipboardList,
  FileText,
  Folder,
  HardDrive,
  Laptop,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Monitor,
  Network,
  Phone,
  Plus,
  Search,
  Send,
  Settings as SettingsIcon,
  Shield,
  Terminal,
  Trash2,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  AGENCY_PHONE_NUMBER,
  CLIENT_REQUESTS_TXT,
  PC_PASSWORDS,
  evaluateTaskProgress,
  getVisibleLeads,
} from '../logic/simulationRules';
import type {
  CrmEntry,
  CrmFolder,
  LaptopState,
  PcId,
  PotentialRating,
  SimulationMemory,
} from '../types/simulation';

interface WindowsOSProps {
  pcId: PcId;
  memory: SimulationMemory;
  laptopState: LaptopState;
  onUnlockPc: (pcId: PcId) => void;
  onLockPc: (pcId: PcId) => void;
  onClose: () => void;
  onPickUpLaptop: () => void;
  onActiveAppTitleChange?: (pcId: PcId, title: string | null) => void;
  onReadClientRequests: () => void;
  onUpdateNotes: (notes: string) => void;
  onAddCrmEntry: (entry: CrmEntry) => void;
  onUpdateCrmEntry: (id: string, patch: Partial<CrmEntry>) => void;
  onUpdateSalesSummary: (text: string, submitted?: boolean) => void;
  onUpdateTechSpec: (patch: Partial<SimulationMemory['techSpec']>) => void;
  onQuickDial: (phoneNumber: string) => void;
}

type WinAppId =
  | 'explorer'
  | 'notepad'
  | 'cmd'
  | 'intranet'
  | 'directory'
  | 'crm'
  | 'specs'
  | 'settings'
  | 'aduc'
  | 'teams'
  | 'calculator'
  | 'calendar'
  | 'tasks';

interface WindowInstance {
  id: string;
  app: WinAppId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  maximized: boolean;
  zIndex: number;
}

interface CustomFile {
  id: string;
  name: string;
  folder: 'Desktop' | 'Documents' | 'Company Shared (Z:)' | 'Recycle Bin';
  content: string;
  modified: string;
  readOnly?: boolean;
  // Where a deleted file came from, so Restore puts it back there.
  restoreTo?: 'Desktop' | 'Documents' | 'Company Shared (Z:)';
}

const WALLPAPERS = [
  {
    id: 'bloom-blue',
    name: 'Windows 11 Dark Bloom',
    bg: 'radial-gradient(circle at 60% 44%, #1d4ed8 0%, #102460 44%, #081230 100%)',
  },
  {
    id: 'slate-pro',
    name: 'Corporate Slate',
    bg: 'radial-gradient(circle at 30% 30%, #334155 0%, #1e293b 50%, #0f172a 100%)',
  },
  {
    id: 'emerald-glow',
    name: 'Deep Forest',
    bg: 'radial-gradient(circle at 68% 36%, #047857 0%, #064e3b 48%, #022c22 100%)',
  },
  {
    id: 'amber-dusk',
    name: 'Warm Studio',
    bg: 'radial-gradient(circle at 55% 40%, #92400e 0%, #451a03 52%, #1c1917 100%)',
  },
];

const AD_USERS = [
  { sam: 'r.sterling', name: 'Boss Richard', dept: 'Executive', groups: ['Domain Admins', 'Exec-Board', 'HDMI-Presenters'], status: 'Active' },
  { sam: 'e.brooks', name: 'Manager Elena', dept: 'Operations', groups: ['Managers', 'Sales-Floor', 'Product-Analysts'], status: 'Active' },
  { sam: 'a.rivera', name: 'Sales Alex', dept: 'Sales', groups: ['Sales-Floor', 'CRM-Users'], status: 'Active' },
  { sam: 'intern.careersim', name: 'CareerSim Intern (You)', dept: 'Trainee', groups: ['Domain Users', 'VPN-Allowed', 'HDMI-Presenters'], status: 'Signed In' },
  { sam: 'it.helpdesk', name: 'IT Support Desk', dept: 'IT Infrastructure', groups: ['Account Operators', 'Helpdesk'], status: 'Active' },
];

export function WindowsOS({
  pcId,
  memory,
  laptopState,
  onUnlockPc,
  onLockPc,
  onClose,
  onPickUpLaptop,
  onActiveAppTitleChange,
  onReadClientRequests,
  onUpdateNotes,
  onAddCrmEntry,
  onUpdateCrmEntry,
  onUpdateSalesSummary,
  onUpdateTechSpec,
  onQuickDial,
}: WindowsOSProps) {
  const isUnlocked = memory.pcUnlocked[pcId];
  const expectedPassword = PC_PASSWORDS[pcId];
  const domainAccount =
    pcId === 'desk'
      ? memory.role === 'sales'
        ? 'CAREERSIM\\intern.sales'
        : 'CAREERSIM\\intern.analyst'
      : 'CAREERSIM\\alex.rivera';

  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Windows Settings live state
  const [wallpaperId, setWallpaperId] = useState('bloom-blue');
  const [wifiOn, setWifiOn] = useState(true);
  const [vpnOn, setVpnOn] = useState(true);
  const [brightness, setBrightness] = useState(100);
  const [settingsTab, setSettingsTab] = useState<'system' | 'network' | 'accounts' | 'hdmi'>('system');

  // Window manager state (real draggable, resizable, minimizable, maximizable!)
  const [windows, setWindows] = useState<WindowInstance[]>(() => [
    {
      id: 'win-init',
      app: pcId === 'desk' ? (memory.role === 'analyst' ? 'explorer' : 'directory') : 'explorer',
      title:
        pcId === 'desk'
          ? memory.role === 'analyst'
            ? 'File Explorer'
            : 'Phone List - Phone directory'
          : 'File Explorer',
      x: 118,
      y: 38,
      width: 790,
      height: 510,
      minimized: false,
      maximized: false,
      zIndex: 10,
    },
  ]);
  const zCounterRef = useRef(15);

  // Drag & resize pointer refs
  const dragRef = useRef<{
    winId: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Notepad & File Explorer state
  const [activeNotepadFile, setActiveNotepadFile] = useState<string>(
    memory.role === 'analyst' ? 'client_requests.txt' : 'notes.txt'
  );
  const [explorerFolder, setExplorerFolder] = useState<
    'Desktop' | 'Documents' | 'Company Shared (Z:)' | 'Recycle Bin'
  >('Desktop');
  const [customFiles, setCustomFiles] = useState<CustomFile[]>([
    {
      id: 'f-handbook',
      name: 'it_login_guide.txt',
      folder: 'Documents',
      content: `CAREERSIM IT - SIGN-IN GUIDE\n\nDomain: CAREERSIM\nYour laptop password: ${PC_PASSWORDS.desk}\nAlex's PC password: ${PC_PASSWORDS.colleague}\n\nMeeting room screen: the HDMI cable is already plugged into the hub on the table. Just plug the loose end into your laptop.`,
      modified: 'Today, 8:30 AM',
      readOnly: true,
    },
    {
      id: 'f-shared',
      name: 'company_rules.txt',
      folder: 'Company Shared (Z:)',
      content: `OFFICE TIPS\n\n1. Be polite on calls. Use the mic or enable typing in Notes.\n2. The pitch meeting is in the glass meeting room. Bring your laptop before the 20 minutes are up.\n3. Richard does not like buzzwords. Keep your pitch plain and clear.`,
      modified: 'Yesterday, 5:42 PM',
      readOnly: true,
    },
  ]);

  // Phone Directory filter state
  const [dirBatchFilter, setDirBatchFilter] = useState<'batch1' | 'batch2' | 'all'>('batch1');
  const [dirSearch, setDirSearch] = useState('');

  // CMD state
  const [cmdInput, setCmdInput] = useState('');
  const [cmdLines, setCmdLines] = useState<string[]>([
    'Microsoft Windows [Version 10.0.26100.2454]',
    '(c) Microsoft Corporation. All rights reserved.',
    '',
  ]);

  // Intranet app page
  const [intranetPage, setIntranetPage] = useState<'home' | 'it' | 'meeting'>('home');

  // Teams chat state
  const [teamsChannel, setTeamsChannel] = useState<'general' | 'sales-floor' | 'it-helpdesk'>('general');
  const [teamsDraft, setTeamsDraft] = useState('');
  const [teamsMessages, setTeamsMessages] = useState<
    Record<'general' | 'sales-floor' | 'it-helpdesk', Array<{ from: string; time: string; text: string }>>
  >({
    general: [
      { from: 'Elena (Manager)', time: '8:45 AM', text: 'Morning all. Please welcome our new intern, starting today.' },
      { from: 'Alex (Sales)', time: '8:52 AM', text: 'Whoever left half a durian puff in the pantry fridge, please claim it before the smell spreads.' },
      { from: 'Richard (Boss)', time: '9:00 AM', text: 'Pitch meeting in 20 minutes, glass meeting room. Bring your laptop. The HDMI cable is on the table.' },
    ],
    'sales-floor': [
      { from: 'Elena (Manager)', time: '8:55 AM', text: 'Heads up, Batch 1 (1 to 25) is quite cold. If nobody bites, call Apex Agency at 555-0100 for Batch 2.' },
      { from: 'Alex (Sales)', time: '8:58 AM', text: 'The furniture boss in Batch 2 is very direct. Have your numbers ready before you call.' },
    ],
    'it-helpdesk': [
      { from: 'IT Support', time: '8:30 AM', text: 'All systems normal this morning.' },
      { from: 'IT Support', time: '8:40 AM', text: 'Meeting room screen: the HDMI cable stays in the hub. Plug the loose end into your laptop, no need to touch the hub.' },
    ],
  });

  // Calculator state
  const [calcExpr, setCalcExpr] = useState('0');

  // ADUC selected OU
  const [adTab, setAdTab] = useState<'users' | 'computers' | 'groups'>('users');

  // CRM quick-add state
  const [newClientName, setNewClientName] = useState('');
  const [newSource, setNewSource] = useState<'Walk-In' | 'Cold Call'>('Walk-In');
  const [newReq, setNewReq] = useState('');
  const [newBudget, setNewBudget] = useState('');
  const [newPotential, setNewPotential] = useState<PotentialRating>('High');
  const [newFolder, setNewFolder] = useState<CrmFolder>('Hot Leads');

  const tasks = useMemo(() => evaluateTaskProgress(memory), [memory]);
  const visibleLeads = useMemo(() => getVisibleLeads(memory), [memory]);

  const currentWallpaper = useMemo(
    () => WALLPAPERS.find((w) => w.id === wallpaperId) || WALLPAPERS[0],
    [wallpaperId]
  );

  // Report topmost open window to 3D laptop monitor mirror
  useEffect(() => {
    if (!onActiveAppTitleChange) return;
    const openWins = windows.filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex);
    const top = openWins[0];
    if (!top) {
      onActiveAppTitleChange(pcId, 'Windows 11 Desktop');
    } else if (top.app === 'notepad') {
      onActiveAppTitleChange(pcId, `Notepad — ${activeNotepadFile}`);
    } else {
      onActiveAppTitleChange(pcId, top.title);
    }
  }, [windows, activeNotepadFile, pcId, onActiveAppTitleChange]);

  // Global pointer drag/resize handlers
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      setWindows((prev) =>
        prev.map((w) => {
          if (w.id !== drag.winId) return w;
          if (drag.mode === 'move') {
            return {
              ...w,
              x: Math.max(-w.width + 140, Math.min(window.innerWidth - 140, drag.origX + dx)),
              y: Math.max(0, Math.min(window.innerHeight - 90, drag.origY + dy)),
            };
          }
          return {
            ...w,
            width: Math.max(360, Math.min(window.innerWidth - w.x, drag.origW + dx)),
            height: Math.max(260, Math.min(window.innerHeight - 52 - w.y, drag.origH + dy)),
          };
        })
      );
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const focusWindow = (id: string) => {
    zCounterRef.current += 1;
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, minimized: false, zIndex: zCounterRef.current } : w))
    );
  };

  const openApp = (app: WinAppId, customTitle?: string) => {
    setStartMenuOpen(false);
    const existing = windows.find((w) => w.app === app);
    if (existing) {
      focusWindow(existing.id);
      return;
    }

    const defaults: Record<WinAppId, { title: string; w: number; h: number }> = {
      explorer: { title: 'File Explorer', w: 780, h: 490 },
      notepad: { title: 'Notepad', w: 640, h: 460 },
      cmd: { title: 'Command Prompt', w: 660, h: 420 },
      intranet: { title: 'CareerSim Intranet', w: 720, h: 470 },
      directory: { title: 'Phone List - Phone directory', w: 820, h: 520 },
      crm: { title: 'CRM Tracker', w: 790, h: 500 },
      specs: { title: 'Pitch Slides', w: 780, h: 500 },
      settings: { title: 'Settings', w: 780, h: 500 },
      aduc: { title: 'Active Directory Users & Computers', w: 780, h: 490 },
      teams: { title: 'Teams', w: 760, h: 480 },
      calculator: { title: 'Calculator', w: 320, h: 430 },
      calendar: { title: 'Calendar', w: 540, h: 430 },
      tasks: { title: 'Today\'s tasks', w: 480, h: 430 },
    };

    zCounterRef.current += 1;
    const offset = (windows.length % 6) * 28;
    const spec = defaults[app];
    setWindows((prev) => [
      ...prev,
      {
        id: `win-${app}-${Date.now()}`,
        app,
        title: customTitle || spec.title,
        x: Math.min(100 + offset, Math.max(24, window.innerWidth - spec.w - 30)),
        y: Math.min(34 + offset, Math.max(16, window.innerHeight - spec.h - 70)),
        width: spec.w,
        height: spec.h,
        minimized: false,
        maximized: false,
        zIndex: zCounterRef.current,
      },
    ]);
  };

  const openTextFileInNotepad = (fileName: string) => {
    setActiveNotepadFile(fileName);
    if (fileName === 'client_requests.txt') {
      onReadClientRequests();
    }
    openApp('notepad', `Notepad — ${fileName}`);
  };

  const closeWindow = (id: string) => {
    setWindows((prev) => prev.filter((w) => w.id !== id));
  };

  const toggleMinimize = (id: string) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, minimized: !w.minimized } : w)));
  };

  const toggleMaximize = (id: string) => {
    zCounterRef.current += 1;
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, maximized: !w.maximized, zIndex: zCounterRef.current } : w
      )
    );
  };

  const startDrag = (e: React.PointerEvent, win: WindowInstance, mode: 'move' | 'resize') => {
    if (win.maximized) return;
    e.stopPropagation();
    focusWindow(win.id);
    dragRef.current = {
      winId: win.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
      origW: win.width,
      origH: win.height,
    };
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim().toLowerCase() === expectedPassword.toLowerCase()) {
      setLoginError('');
      setPasswordInput('');
      onUnlockPc(pcId);
    } else {
      setLoginError('That password is incorrect. Try again.');
    }
  };

  const runCmd = (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    const lower = cmd.toLowerCase();
    const out: string[] = [`C:\\Users\\Intern> ${cmd}`];

    if (lower === 'cls' || lower === 'clear') {
      setCmdLines([]);
      setCmdInput('');
      return;
    } else if (lower === 'help') {
      out.push('Available commands: dir, whoami, ipconfig, net user, gpupdate, type notes.txt, type client_requests.txt, ping dc01, ver, cls');
    } else if (lower === 'whoami') {
      out.push(domainAccount.toLowerCase());
    } else if (lower === 'ver') {
      out.push('Microsoft Windows 11 Enterprise [Version 10.0.26100.2454]');
    } else if (lower === 'dir' || lower === 'ls') {
      out.push(' Directory of C:\\Users\\Intern\\Desktop');
      out.push('  notes.txt                  (Live synced)');
      out.push('  client_requests.txt        (3 client requests)');
      out.push('  phone_directory_50.app     (Batch 1 + Batch 2)');
      out.push('  it_login_guide.txt');
    } else if (lower === 'ipconfig') {
      out.push('Ethernet / Wi-Fi Adapter CAREERSIM-CORP-5G:');
      out.push(`   Status . . . . . . . . . : ${wifiOn ? 'Connected' : 'Disconnected'}`);
      out.push('   IPv4 Address . . . . . . : 10.42.8.14');
      out.push('   DNS Server . . . . . . . : 10.42.0.10 (dc01.careersim.corp)');
      out.push(`   Corporate VPN  . . . . . : ${vpnOn ? 'CAREERSIM-CORP-VPN (Up)' : 'Disconnected'}`);
    } else if (lower === 'net user') {
      out.push('User accounts for \\\\DC01.CAREERSIM.CORP');
      out.push('r.sterling    e.brooks    a.rivera    intern.careersim    it.helpdesk');
    } else if (lower === 'gpupdate' || lower === 'gpupdate /force') {
      out.push('Updating policy...');
      out.push('Computer Policy update has completed successfully.');
      out.push('User Policy update has completed successfully.');
    } else if (lower.startsWith('ping')) {
      out.push('Pinging dc01.careersim.corp [10.42.0.10] with 32 bytes of data:');
      out.push('Reply from 10.42.0.10: bytes=32 time=3ms TTL=128');
      out.push('Reply from 10.42.0.10: bytes=32 time=2ms TTL=128');
    } else if (lower === 'type notes.txt') {
      out.push(memory.notes.trim() || '(notes.txt is currently empty)');
    } else if (lower === 'type client_requests.txt') {
      onReadClientRequests();
      out.push(...CLIENT_REQUESTS_TXT.split('\n').slice(0, 18), '... (open in Notepad to read all)');
    } else {
      out.push(`'${cmd}' is not recognized. Type "help" for available commands.`);
    }

    setCmdLines((prev) => [...prev, ...out, '']);
    setCmdInput('');
  };

  const handleCalcPress = (key: string) => {
    if (key === 'C') {
      setCalcExpr('0');
      return;
    }
    if (key === '=') {
      try {
        const sanitized = calcExpr.replace(/[^0-9+\-*/.() ]/g, '');
        const result = Function(`"use strict"; return (${sanitized || '0'})`)();
        setCalcExpr(String(Number.isFinite(result) ? Number(result.toFixed(4)) : 'Error'));
      } catch {
        setCalcExpr('Error');
      }
      return;
    }
    setCalcExpr((prev) => (prev === '0' || prev === 'Error' ? key : prev + key));
  };

  const handleCreateCustomFile = () => {
    const id = `f-${Date.now()}`;
    const name = `new_note_${customFiles.length + 1}.txt`;
    setCustomFiles((prev) => [
      ...prev,
      { id, name, folder: explorerFolder === 'Recycle Bin' ? 'Desktop' : explorerFolder, content: '', modified: 'Just now' },
    ]);
    openTextFileInNotepad(name);
  };

  const handleDeleteCustomFile = (id: string) => {
    setCustomFiles((prev) =>
      prev.map((f) => (f.id === id && f.folder !== 'Recycle Bin' ? { ...f, folder: 'Recycle Bin', restoreTo: f.folder } : f))
    );
  };

  const handleRestoreCustomFile = (id: string) => {
    setCustomFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, folder: f.restoreTo ?? 'Desktop', restoreTo: undefined } : f))
    );
  };

  const handleSaveCrm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    onAddCrmEntry({
      id: `crm-${Date.now()}`,
      clientName: newClientName.trim(),
      source: newSource,
      requirements: newReq.trim(),
      budgetOrTimeline: newBudget.trim(),
      potential: newPotential,
      folder: newFolder,
    });
    setNewClientName('');
    setNewReq('');
    setNewBudget('');
  };

  const activeCustomFile = customFiles.find((f) => f.name === activeNotepadFile);
  const currentNotepadText =
    activeNotepadFile === 'notes.txt'
      ? memory.notes
      : activeNotepadFile === 'client_requests.txt'
        ? CLIENT_REQUESTS_TXT
        : activeCustomFile?.content ?? '';

  const isNotepadReadOnly =
    activeNotepadFile === 'client_requests.txt' || Boolean(activeCustomFile?.readOnly);

  const handleNotepadChange = (val: string) => {
    if (activeNotepadFile === 'notes.txt') {
      onUpdateNotes(val);
    } else if (activeCustomFile && !activeCustomFile.readOnly) {
      setCustomFiles((prev) =>
        prev.map((f) => (f.id === activeCustomFile.id ? { ...f, content: val, modified: 'Just now' } : f))
      );
    }
  };

  // =========================================================================
  // 1. WINDOWS DOMAIN LOGIN SCREEN (ACTIVE DIRECTORY AUTH)
  // =========================================================================
  if (!isUnlocked) {
    return (
      <div
        role="dialog"
        aria-label="Windows sign-in"
        className="fixed inset-0 z-40 flex flex-col items-center justify-center text-white select-none"
        style={{ background: currentWallpaper.bg }}
      >
        <button
          type="button"
          onClick={onClose}
          className="fixed top-5 right-6 px-3.5 py-2 rounded-lg bg-black/40 hover:bg-black/60 border border-white/15 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>{pcId === 'desk' ? 'Close laptop' : 'Step away from PC'}</span>
        </button>

        <div className="w-full max-w-sm px-6 text-center space-y-5">
          <div className="w-24 h-24 mx-auto rounded-full bg-white/15 border border-white/25 flex items-center justify-center shadow-2xl">
            <Shield className="w-10 h-10 text-sky-300" />
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight">
              {pcId === 'desk' ? 'Intern' : 'Alex Rivera'}
            </h2>
            <p className="text-xs text-white/70">{domainAccount}</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div className="flex items-center rounded-lg bg-black/45 border border-white/25 overflow-hidden focus-within:border-sky-400">
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password"
                aria-label="Windows password"
                autoFocus
                className="flex-1 bg-transparent px-3.5 py-2.5 text-sm text-white placeholder:text-white/50 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Sign in"
                className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-xs font-semibold cursor-pointer"
              >
                Sign in
              </button>
            </div>
            {loginError && (
              <p className="text-xs text-amber-300 font-medium">{loginError}</p>
            )}
          </form>

          <p className="text-xs text-white/55">
            {pcId === 'desk' ? 'Forgot it? The password is in the handbook on your desk.' : 'Alex keeps his password in the handbook too.'}
          </p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. FULL WINDOWS 11 ENTERPRISE DESKTOP (REAL DRAG / RESIZE / MIN / MAX)
  // =========================================================================
  type LaunchItem = { label: string; icon: typeof Folder; onClick: () => void; color: string };
  const desktopIcons: LaunchItem[] = [
    { label: 'This PC', icon: HardDrive, onClick: () => openApp('explorer'), color: 'text-sky-300' },
    { label: 'notes.txt', icon: FileText, onClick: () => openTextFileInNotepad('notes.txt'), color: 'text-amber-300' },
    ...(memory.role === 'analyst'
      ? [
          { label: 'client_requests.txt', icon: FileText, onClick: () => openTextFileInNotepad('client_requests.txt'), color: 'text-emerald-300' },
          { label: 'Pitch Slides', icon: Briefcase, onClick: () => openApp('specs'), color: 'text-orange-300' },
        ]
      : [
          { label: 'Phone List', icon: Phone, onClick: () => openApp('directory'), color: 'text-green-300' },
          { label: 'CRM Tracker', icon: Briefcase, onClick: () => openApp('crm'), color: 'text-orange-300' },
        ]),
    { label: 'Intranet', icon: Building2, onClick: () => openApp('intranet'), color: 'text-cyan-300' },
    { label: 'Teams', icon: MessageSquare, onClick: () => openApp('teams'), color: 'text-indigo-300' },
  ];
  // Start menu: everything on the desktop plus the system apps.
  const startItems: LaunchItem[] = [
    ...desktopIcons,
    { label: 'Settings', icon: SettingsIcon, onClick: () => openApp('settings'), color: 'text-slate-200' },
    { label: 'Calendar', icon: CalendarIcon, onClick: () => openApp('calendar'), color: 'text-violet-300' },
    { label: 'Calculator', icon: CalcIcon, onClick: () => openApp('calculator'), color: 'text-teal-300' },
    { label: 'Command Prompt', icon: Terminal, onClick: () => openApp('cmd'), color: 'text-emerald-400' },
    { label: 'Active Directory', icon: Shield, onClick: () => openApp('aduc'), color: 'text-blue-300' },
  ];

  const filteredDirectoryLeads = visibleLeads.filter((l) => {
    if (dirBatchFilter === 'batch1' && l.batch !== 1) return false;
    if (dirBatchFilter === 'batch2' && l.batch !== 2) return false;
    if (!dirSearch.trim()) return true;
    const q = dirSearch.toLowerCase();
    return (
      l.name.toLowerCase().includes(q) ||
      l.business.toLowerCase().includes(q) ||
      l.phone.includes(q) ||
      String(l.index).includes(q)
    );
  });

  const renderWindowBody = (win: WindowInstance) => {
    // --- FILE EXPLORER ---
    if (win.app === 'explorer') {
      const virtualEntries: Array<{
        id: string;
        name: string;
        kind: 'txt' | 'app';
        size: string;
        modified: string;
        onOpen: () => void;
        canDelete?: boolean;
        inBin?: boolean;
      }> = [];

      if (explorerFolder === 'Desktop') {
        virtualEntries.push(
          {
            id: 'sys-notes',
            name: 'notes.txt',
            kind: 'txt',
            size: `${Math.max(1, Math.ceil(memory.notes.length / 100))} KB`,
            modified: 'Just now',
            onOpen: () => openTextFileInNotepad('notes.txt'),
          },
          {
            id: 'sys-requests',
            name: 'client_requests.txt',
            kind: 'txt',
            size: '3 KB',
            modified: 'Today, 8:50 AM',
            onOpen: () => openTextFileInNotepad('client_requests.txt'),
          },
          {
            id: 'sys-dir',
            name: 'Phone List',
            kind: 'app',
            size: 'Shortcut',
            modified: 'Today, 8:15 AM',
            onOpen: () => openApp('directory'),
          }
        );
      }

      customFiles
        .filter((f) => f.folder === explorerFolder)
        .forEach((f) => {
          virtualEntries.push({
            id: f.id,
            name: f.name,
            kind: 'txt',
            size: `${Math.max(1, Math.ceil(f.content.length / 100))} KB`,
            modified: f.modified,
            onOpen: () => openTextFileInNotepad(f.name),
            canDelete: !f.readOnly && explorerFolder !== 'Recycle Bin',
            inBin: explorerFolder === 'Recycle Bin',
          });
        });

      return (
        <div className="flex flex-col h-full bg-[#191b1f] text-slate-100 text-xs">
          {/* Explorer toolbar */}
          <div className="flex items-center gap-2 px-3 py-2 bg-[#22252b] border-b border-white/10">
            <button
              type="button"
              onClick={handleCreateCustomFile}
              className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New
            </button>
            <div className="flex-1 bg-[#14161a] border border-white/10 rounded px-2.5 py-1 font-mono text-[11px] text-slate-300">
              {explorerFolder === 'Company Shared (Z:)' ? 'Z:\\' : `C:\\Users\\Intern\\${explorerFolder}`}
            </div>
          </div>

          <div className="flex flex-1 min-h-0">
            {/* Sidebar */}
            <div className="w-44 border-r border-white/10 p-2 space-y-1 bg-[#16181c]">
              {(['Desktop', 'Documents', 'Company Shared (Z:)', 'Recycle Bin'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setExplorerFolder(f)}
                  className={`w-full text-left px-2.5 py-1.5 rounded flex items-center gap-2 cursor-pointer ${
                    explorerFolder === f ? 'bg-sky-600/30 text-sky-200 font-medium' : 'hover:bg-white/5 text-slate-300'
                  }`}
                >
                  {f === 'Recycle Bin' ? <Trash2 className="w-3.5 h-3.5" /> : <Folder className="w-3.5 h-3.5 text-amber-300" />}
                  <span className="truncate">{f}</span>
                </button>
              ))}
            </div>

            {/* File list */}
            <div className="flex-1 p-3 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[11px] text-slate-400 border-b border-white/10">
                    <th className="py-1.5 font-medium">Name</th>
                    <th className="py-1.5 font-medium">Date modified</th>
                    <th className="py-1.5 font-medium">Size</th>
                    <th className="py-1.5 font-medium text-right"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {virtualEntries.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        This folder is empty.
                      </td>
                    </tr>
                  ) : (
                    virtualEntries.map((item) => (
                      <tr
                        key={item.id}
                        onDoubleClick={item.onOpen}
                        className="border-b border-white/5 hover:bg-white/5 cursor-pointer"
                      >
                        <td className="py-2 flex items-center gap-2 font-medium">
                          <FileText className="w-4 h-4 text-sky-300 shrink-0" />
                          <span>{item.name}</span>
                        </td>
                        <td className="py-2 text-slate-400">{item.modified}</td>
                        <td className="py-2 text-slate-400">{item.size}</td>
                        <td className="py-2 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={item.onOpen}
                            className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] cursor-pointer"
                          >
                            Open
                          </button>
                          {item.canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomFile(item.id)}
                              className="px-2 py-0.5 rounded bg-red-900/50 hover:bg-red-800/70 text-[11px] text-red-200 cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                          {item.inBin && (
                            <button
                              type="button"
                              onClick={() => handleRestoreCustomFile(item.id)}
                              className="px-2 py-0.5 rounded bg-emerald-800/60 hover:bg-emerald-700 text-[11px] text-emerald-100 cursor-pointer"
                            >
                              Restore
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    // --- NOTEPAD ---
    if (win.app === 'notepad') {
      const fileTabs = ['notes.txt', 'client_requests.txt', ...customFiles.filter((f) => f.folder !== 'Recycle Bin').map((f) => f.name)];
      return (
        <div className="flex flex-col h-full bg-[#181a1f] text-slate-100">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#22252c] border-b border-white/10 overflow-x-auto">
            {fileTabs.map((fname) => (
              <button
                key={fname}
                type="button"
                onClick={() => {
                  setActiveNotepadFile(fname);
                  if (fname === 'client_requests.txt') onReadClientRequests();
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-mono whitespace-nowrap cursor-pointer ${
                  activeNotepadFile === fname
                    ? 'bg-sky-600 text-white font-semibold'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300'
                }`}
              >
                {fname}
              </button>
            ))}
          </div>
          <textarea
            value={currentNotepadText}
            onChange={(e) => handleNotepadChange(e.target.value)}
            readOnly={isNotepadReadOnly}
            placeholder={activeNotepadFile === 'notes.txt' ? 'Type your notes here.' : ''}
            className="flex-1 w-full bg-[#14161a] text-slate-100 font-mono text-xs leading-relaxed p-4 resize-none focus:outline-none"
          />
          <div className="px-3 py-1 bg-[#20232a] border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {activeNotepadFile === 'notes.txt'
                ? 'Saved automatically'
                : isNotepadReadOnly
                  ? 'Read-only'
                  : 'Saved automatically'}
            </span>
            <span>{currentNotepadText.length} characters · UTF-8</span>
          </div>
        </div>
      );
    }

    // --- 50-NUMBER PHONE DIRECTORY ---
    if (win.app === 'directory') {
      const calledTotal = memory.leads.filter((l) => l.status !== 'uncontacted').length;
      return (
        <div className="flex flex-col h-full bg-[#161920] text-slate-100 text-xs">
          <div className="p-3 bg-[#1f2430] border-b border-white/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm text-white">Phone directory</h3>
                <p className="text-[11px] text-slate-300">
                  Called {calledTotal} of {memory.agencyDirectoryUnlocked ? 50 : 25}
                  {!memory.agencyDirectoryUnlocked && <> · Batch 2 comes from Apex Agency</>}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onQuickDial(AGENCY_PHONE_NUMBER)}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call Apex Agency</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex rounded-lg bg-black/30 p-0.5 border border-white/10">
                <button
                  type="button"
                  onClick={() => setDirBatchFilter('batch1')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    dirBatchFilter === 'batch1' ? 'bg-sky-600 text-white' : 'text-slate-300'
                  }`}
                >
                  Batch 1 (#01–#25)
                </button>
                <button
                  type="button"
                  onClick={() => setDirBatchFilter('batch2')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    dirBatchFilter === 'batch2' ? 'bg-sky-600 text-white' : 'text-slate-300'
                  }`}
                >
                  Batch 2 (#26–#50)
                </button>
                <button
                  type="button"
                  onClick={() => setDirBatchFilter('all')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    dirBatchFilter === 'all' ? 'bg-sky-600 text-white' : 'text-slate-300'
                  }`}
                >
                  All
                </button>
              </div>
              <input
                type="text"
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
                placeholder="Search name, shop or number"
                className="flex-1 bg-black/35 border border-white/15 rounded-lg px-2.5 py-1 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {dirBatchFilter === 'batch2' && !memory.agencyDirectoryUnlocked ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-3 p-6">
                <Lock className="w-10 h-10 text-amber-400" />
                <p className="text-sm font-semibold text-white">You don't have Batch 2 yet</p>
                <p className="text-xs text-slate-300 max-w-sm">
                  Call Apex Agency at <span className="font-mono text-amber-300">{AGENCY_PHONE_NUMBER}</span> and ask for the next 25 numbers.
                </p>
                <button
                  type="button"
                  onClick={() => onQuickDial(AGENCY_PHONE_NUMBER)}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                >
                  Call Apex Agency
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredDirectoryLeads.map((lead) => {
                  const statusColor =
                    lead.status === 'walk_in_booked' || lead.status === 'phone_deal'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : lead.status === 'rejected' || lead.status === 'no_answer'
                        ? 'bg-red-500/15 text-red-300 border-red-500/30'
                        : 'bg-white/5 text-slate-300 border-white/10';
                  return (
                    <div
                      key={lead.id}
                      className="rounded-lg bg-[#1e222b] border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-slate-400">
                            #{String(lead.index).padStart(2, '0')}
                          </span>
                          <p className="font-semibold text-white truncate">{lead.business}</p>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {lead.name} · <span className="font-mono text-sky-300">{lead.phone}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {lead.status !== 'uncontacted' && (
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] ${statusColor}`}>
                            {lead.status === 'no_answer'
                              ? 'No answer'
                              : lead.status === 'walk_in_booked'
                                ? 'Visiting'
                                : lead.status === 'phone_deal'
                                  ? 'RM 5,000 deal'
                                  : lead.status === 'rejected'
                                    ? 'Not interested'
                                    : lead.status.replace(/_/g, ' ')}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onQuickDial(lead.phone)}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Call
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      );
    }

    // --- SETTINGS ---
    if (win.app === 'settings') {
      return (
        <div className="flex h-full bg-[#181b21] text-slate-100 text-xs">
          <div className="w-48 bg-[#13161b] border-r border-white/10 p-2.5 space-y-1">
            {[
              { id: 'system', label: 'System', icon: Monitor },
              { id: 'network', label: 'Network & internet', icon: Wifi },
              { id: 'accounts', label: 'Accounts', icon: Shield },
              { id: 'hdmi', label: 'Display', icon: Laptop },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSettingsTab(t.id as typeof settingsTab)}
                className={`w-full text-left px-3 py-2 rounded-lg flex items-center gap-2 cursor-pointer ${
                  settingsTab === t.id ? 'bg-sky-600/30 text-sky-200 font-semibold' : 'hover:bg-white/5 text-slate-300'
                }`}
              >
                <t.icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 p-5 overflow-y-auto space-y-4">
            {settingsTab === 'system' && (
              <>
                <h3 className="text-base font-bold text-white">System</h3>
                <div className="rounded-lg bg-white/5 border border-white/10 p-3.5 space-y-1.5">
                  <p className="font-semibold text-white">CAREERSIM-LAPTOP-014</p>
                  <p className="text-slate-400">Windows 11 Enterprise 24H2 · Intel Core Ultra 7 · 16 GB RAM</p>
                </div>
                <div className="space-y-2">
                  <label className="block font-medium text-slate-200">
                    Brightness: {brightness}%
                  </label>
                  <input
                    type="range"
                    min={60}
                    max={100}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </div>
                <div className="space-y-2">
                  <p className="font-medium text-slate-200">Background</p>
                  <div className="grid grid-cols-2 gap-2">
                    {WALLPAPERS.map((wp) => (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => setWallpaperId(wp.id)}
                        className={`p-2 rounded-lg border text-left cursor-pointer ${
                          wallpaperId === wp.id ? 'border-sky-400 bg-sky-500/15' : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="h-10 rounded mb-1.5" style={{ background: wp.bg }} />
                        <p className="text-[11px] font-medium">{wp.name}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {settingsTab === 'network' && (
              <>
                <h3 className="text-base font-bold text-white">Network & internet</h3>
                <div className="rounded-lg bg-white/5 border border-white/10 p-3.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-white">Wi-Fi</p>
                    <p className="text-slate-400">CareerSim-Office</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWifiOn((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      wifiOn ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {wifiOn ? 'Connected' : 'Off'}
                  </button>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-3.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-white">VPN</p>
                    <p className="text-slate-400">CareerSim office VPN</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVpnOn((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      vpnOn ? 'bg-sky-600 text-white' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {vpnOn ? 'Connected' : 'Connect'}
                  </button>
                </div>
              </>
            )}

            {settingsTab === 'accounts' && (
              <>
                <h3 className="text-base font-bold text-white">Accounts</h3>
                <div className="rounded-lg bg-white/5 border border-white/10 p-4 space-y-2">
                  <p className="font-semibold text-white">{pcId === 'desk' ? 'Intern' : 'Alex Rivera'}</p>
                  <p className="text-slate-400">{domainAccount} · Work account</p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onLockPc(pcId)}
                      className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </>
            )}

            {settingsTab === 'hdmi' && (
              <>
                <h3 className="text-base font-bold text-white">Display</h3>
                <div className="rounded-lg bg-white/5 border border-white/10 p-4 space-y-1.5">
                  <p className="font-semibold text-white">
                    {laptopState === 'meeting_table' ? '2 displays' : '1 display'}
                  </p>
                  <p className="text-slate-400">
                    {laptopState === 'meeting_table'
                      ? 'Built-in screen and Meeting room screen (HDMI), duplicated'
                      : 'Built-in screen. Plug in the meeting room HDMI cable to present.'}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      );
    }

    // --- ACTIVE DIRECTORY USERS & COMPUTERS ---
    if (win.app === 'aduc') {
      return (
        <div className="flex flex-col h-full bg-[#161920] text-slate-100 text-xs">
          <div className="px-3 py-2 bg-[#202531] border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-400" />
              <span className="font-semibold">Active Directory Users and Computers — careersim.corp</span>
            </div>
            <span className="text-[11px] text-emerald-300">Connected</span>
          </div>
          <div className="flex flex-1 min-h-0">
            <div className="w-44 bg-[#12151b] border-r border-white/10 p-2 space-y-1">
              {[
                { id: 'users', label: 'Users (5)', icon: Users },
                { id: 'computers', label: 'Computers (3)', icon: Monitor },
                { id: 'groups', label: 'Security Groups', icon: Network },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdTab(t.id as typeof adTab)}
                  className={`w-full text-left px-2.5 py-1.5 rounded flex items-center gap-2 cursor-pointer ${
                    adTab === t.id ? 'bg-sky-600/30 text-sky-200 font-semibold' : 'hover:bg-white/5 text-slate-300'
                  }`}
                >
                  <t.icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
            <div className="flex-1 p-3 overflow-y-auto">
              {adTab === 'users' && (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[11px] text-slate-400 border-b border-white/10">
                      <th className="py-1.5">Account</th>
                      <th className="py-1.5">Name</th>
                      <th className="py-1.5">Groups</th>
                      <th className="py-1.5">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {AD_USERS.map((u) => (
                      <tr key={u.sam} className="border-b border-white/5">
                        <td className="py-2 font-mono text-sky-300">{u.sam}</td>
                        <td className="py-2">{u.name}</td>
                        <td className="py-2 text-slate-400">{u.groups.join(', ')}</td>
                        <td className="py-2 text-emerald-300">{u.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {adTab === 'computers' && (
                <div className="space-y-2">
                  {[
                    { name: 'CAREERSIM-LAPTOP-014', role: 'Your work laptop', status: 'Online' },
                    { name: 'CAREERSIM-DESK-022', role: "Alex's desktop", status: 'Online' },
                    { name: 'MEETING-ROOM-01', role: 'Meeting room screen', status: laptopState === 'meeting_table' ? 'In use' : 'Idle' },
                  ].map((c) => (
                    <div key={c.name} className="p-2.5 rounded bg-white/5 border border-white/10 flex justify-between">
                      <div>
                        <p className="font-mono font-semibold text-white">{c.name}</p>
                        <p className="text-slate-400">{c.role}</p>
                      </div>
                      <span className="text-sky-300 font-mono">{c.status}</span>
                    </div>
                  ))}
                </div>
              )}
              {adTab === 'groups' && (
                <div className="space-y-2">
                  {['Domain Admins', 'Sales-Floor', 'Product-Analysts', 'HDMI-Presenters', 'VPN-Allowed'].map((g) => (
                    <div key={g} className="p-2.5 rounded bg-white/5 border border-white/10 flex justify-between">
                      <span className="font-semibold text-white">{g}</span>
                      <span className="text-slate-400">Security group</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // --- COMMAND PROMPT ---
    if (win.app === 'cmd') {
      return (
        <div className="flex flex-col h-full bg-[#0c0c0c] text-[#d1fae5] font-mono text-xs p-3">
          <div className="flex-1 overflow-y-auto space-y-0.5 whitespace-pre-wrap">
            {cmdLines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCmd(cmdInput);
            }}
            className="flex items-center gap-2 pt-2 border-t border-white/10"
          >
            <span className="text-emerald-400 shrink-0">C:\Users\Intern&gt;</span>
            <input
              type="text"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              aria-label="Command"
              className="flex-1 bg-transparent text-white focus:outline-none"
            />
          </form>
        </div>
      );
    }

    // --- COMPANY INTRANET ---
    if (win.app === 'intranet') {
      const minsLeft = Math.max(0, Math.ceil((memory.meetingDeadlineSeconds - memory.elapsedSeconds) / 60));
      const pages = [
        { id: 'home', label: 'Home' },
        { id: 'it', label: 'IT help' },
        { id: 'meeting', label: 'Meeting room guide' },
      ] as const;
      return (
        <div className="flex h-full bg-[#1b1e24] text-slate-100 text-xs">
          <nav aria-label="Intranet pages" className="w-44 bg-[#15171c] border-r border-white/10 p-2.5 space-y-1">
            <div className="flex items-center gap-2 px-2 pb-2.5 mb-1 border-b border-white/10">
              <Building2 className="w-4 h-4 text-cyan-300" />
              <span className="font-semibold text-white">CareerSim</span>
            </div>
            {pages.map((pg) => (
              <button
                key={pg.id}
                type="button"
                onClick={() => setIntranetPage(pg.id)}
                aria-current={intranetPage === pg.id ? 'page' : undefined}
                className={`w-full text-left px-2.5 py-1.5 rounded cursor-pointer ${
                  intranetPage === pg.id ? 'bg-cyan-600/25 text-cyan-100 font-semibold' : 'hover:bg-white/5 text-slate-300'
                }`}
              >
                {pg.label}
              </button>
            ))}
          </nav>
          <div className="flex-1 p-5 overflow-y-auto space-y-3 leading-relaxed">
            {intranetPage === 'it' ? (
              <>
                <h3 className="text-base font-bold text-white">IT help</h3>
                <p className="text-slate-300">Forgot your laptop password? It is in the handbook on your desk.</p>
                <p className="text-slate-300">Speak clearly into your mic, or enable typing during calls in Notes.</p>
                <p className="text-slate-300">Something not working? Message us in Teams under it-helpdesk.</p>
              </>
            ) : intranetPage === 'meeting' ? (
              <>
                <h3 className="text-base font-bold text-white">Presenting in the glass meeting room</h3>
                <ol className="list-decimal pl-4 space-y-1.5 text-slate-300">
                  <li>Put your points in <span className="font-mono text-amber-300">notes.txt</span> first. Your slides are made from it.</li>
                  <li>Close your laptop and carry it to the glass meeting room.</li>
                  <li>The HDMI cable is already plugged into the hub on the table. Pick up the loose end.</li>
                  <li>Set your laptop on the table and plug the cable in. The screen comes on by itself.</li>
                </ol>
              </>
            ) : (
              <>
                <h3 className="text-base font-bold text-white">Good morning</h3>
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3">
                  <p className="font-semibold text-amber-200">Pitch meeting in about {minsLeft} min</p>
                  <p className="text-slate-300 mt-0.5">Glass meeting room, with Richard and Elena.</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {memory.role === 'analyst' ? (
                    <button
                      type="button"
                      onClick={() => openTextFileInNotepad('client_requests.txt')}
                      className="p-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-left cursor-pointer"
                    >
                      <p className="font-semibold text-emerald-300">Client requests</p>
                      <p className="text-slate-400 mt-0.5">From Alex in Sales</p>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openApp('directory')}
                      className="p-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-left cursor-pointer"
                    >
                      <p className="font-semibold text-sky-300">Phone List</p>
                      <p className="text-slate-400 mt-0.5">Today's call list</p>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIntranetPage('meeting')}
                    className="p-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-left cursor-pointer"
                  >
                    <p className="font-semibold text-cyan-300">Meeting room guide</p>
                    <p className="text-slate-400 mt-0.5">How to plug in and present</p>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      );
    }

    // --- MICROSOFT TEAMS ---
    if (win.app === 'teams') {
      const msgs = teamsMessages[teamsChannel];
      return (
        <div className="flex h-full bg-[#1b1c26] text-slate-100 text-xs">
          <div className="w-40 bg-[#14151e] border-r border-white/10 p-2 space-y-1">
            <p className="px-2 py-1 text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Channels</p>
            {(['general', 'sales-floor', 'it-helpdesk'] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setTeamsChannel(ch)}
                className={`w-full text-left px-2.5 py-1.5 rounded cursor-pointer ${
                  teamsChannel === ch ? 'bg-indigo-600/35 text-indigo-200 font-semibold' : 'hover:bg-white/5 text-slate-300'
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
          <div className="flex-1 flex flex-col">
            <div className="flex-1 p-3 overflow-y-auto space-y-2.5">
              {msgs.map((m, idx) => (
                <div key={idx} className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <div className="flex items-center justify-between text-[11px] mb-0.5">
                    <span className="font-semibold text-indigo-300">{m.from}</span>
                    <span className="text-slate-500">{m.time}</span>
                  </div>
                  <p className="text-slate-200">{m.text}</p>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!teamsDraft.trim()) return;
                setTeamsMessages((prev) => ({
                  ...prev,
                  [teamsChannel]: [
                    ...prev[teamsChannel],
                    { from: 'You', time: 'Now', text: teamsDraft.trim() },
                  ],
                }));
                setTeamsDraft('');
              }}
              className="p-2.5 border-t border-white/10 flex gap-2"
            >
              <input
                type="text"
                value={teamsDraft}
                onChange={(e) => setTeamsDraft(e.target.value)}
                placeholder={`Message ${teamsChannel}`}
                aria-label={`Message ${teamsChannel}`}
                className="flex-1 bg-black/30 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                aria-label="Send Teams message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      );
    }

    // --- CRM TRACKER (SALES) ---
    if (win.app === 'crm') {
      return (
        <div className="flex flex-col h-full bg-[#171a21] text-slate-100 text-xs overflow-y-auto p-4 space-y-4">
          <form onSubmit={handleSaveCrm} className="rounded-lg bg-white/5 border border-white/10 p-3 space-y-2.5">
            <h3 className="font-semibold text-sm text-white">Add a lead</h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="Shop or client name"
                className="bg-black/35 border border-white/15 rounded px-2.5 py-1.5 text-white"
              />
              <input
                type="text"
                value={newBudget}
                onChange={(e) => setNewBudget(e.target.value)}
                placeholder="Budget or timeline"
                className="bg-black/35 border border-white/15 rounded px-2.5 py-1.5 text-white"
              />
            </div>
            <textarea
              value={newReq}
              onChange={(e) => setNewReq(e.target.value)}
              placeholder="What do they need?"
              rows={2}
              className="w-full bg-black/35 border border-white/15 rounded px-2.5 py-1.5 text-white resize-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={newSource}
                onChange={(e) => setNewSource(e.target.value as 'Walk-In' | 'Cold Call')}
                className="bg-[#232733] border border-white/15 rounded px-2 py-1"
              >
                <option value="Walk-In">Walk-In</option>
                <option value="Cold Call">Cold Call</option>
              </select>
              <select
                value={newPotential}
                onChange={(e) => setNewPotential(e.target.value as PotentialRating)}
                className="bg-[#232733] border border-white/15 rounded px-2 py-1"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <select
                value={newFolder}
                onChange={(e) => setNewFolder(e.target.value as CrmFolder)}
                className="bg-[#232733] border border-white/15 rounded px-2 py-1"
              >
                <option value="Hot Leads">Hot Leads</option>
                <option value="Follow-Up">Follow-Up</option>
                <option value="Not Suitable">Not Suitable</option>
              </select>
              <button
                type="submit"
                className="ml-auto px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <h4 className="font-semibold text-slate-300">Leads ({memory.crmEntries.length})</h4>
            {memory.crmEntries.map((c) => (
              <div key={c.id} className="rounded-lg bg-white/5 border border-white/10 p-3 flex justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">
                    {c.clientName} · <span className="text-amber-300">{c.budgetOrTimeline || 'No budget'}</span>
                  </p>
                  <p className="text-slate-300 mt-0.5">{c.requirements || 'No notes'}</p>
                </div>
                <select
                  value={c.folder}
                  onChange={(e) => onUpdateCrmEntry(c.id, { folder: e.target.value as CrmFolder })}
                  className="bg-[#232733] border border-white/15 rounded px-2 py-1 self-start"
                >
                  <option value="Hot Leads">Hot Leads</option>
                  <option value="Follow-Up">Follow-Up</option>
                  <option value="Not Suitable">Not Suitable</option>
                </select>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <h4 className="font-semibold text-slate-300">Summary for the meeting</h4>
            <textarea
              value={memory.salesSummaryReport}
              onChange={(e) => onUpdateSalesSummary(e.target.value)}
              rows={3}
              placeholder="A few lines on who is worth following up, and why"
              className="w-full bg-black/35 border border-white/15 rounded p-2.5 text-white resize-none"
            />
          </div>
        </div>
      );
    }

    // --- SPECS & SLIDES (ANALYST) ---
    if (win.app === 'specs') {
      return (
        <div className="flex flex-col h-full bg-[#171a21] text-slate-100 text-xs overflow-y-auto p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-white">Pitch Slides</h3>
            <button
              type="button"
              onClick={() => openTextFileInNotepad('client_requests.txt')}
              className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-medium cursor-pointer"
            >
              Open client_requests.txt
            </button>
          </div>
          <textarea
            value={memory.techSpec.clientProblem}
            onChange={(e) => onUpdateTechSpec({ clientProblem: e.target.value })}
            rows={2}
            placeholder="1. What problem does each client have?"
            className="w-full bg-black/35 border border-white/15 rounded p-2.5 text-white resize-none"
          />
          <textarea
            value={memory.techSpec.proposedSolution}
            onChange={(e) => onUpdateTechSpec({ proposedSolution: e.target.value })}
            rows={2}
            placeholder="2. What should we build or set up for them?"
            className="w-full bg-black/35 border border-white/15 rounded p-2.5 text-white resize-none"
          />
          <textarea
            value={memory.techSpec.technicalRequirements}
            onChange={(e) => onUpdateTechSpec({ technicalRequirements: e.target.value })}
            rows={2}
            placeholder="3. What could go wrong, and what do we need to check first?"
            className="w-full bg-black/35 border border-white/15 rounded p-2.5 text-white resize-none"
          />
        </div>
      );
    }

    // --- CALCULATOR ---
    if (win.app === 'calculator') {
      const keys = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', 'C', '0', '=', '+'];
      return (
        <div className="flex flex-col h-full bg-[#1b1d22] p-3 gap-2.5">
          <div className="bg-black/50 rounded-lg px-3 py-4 text-right font-mono text-2xl text-white truncate">
            {calcExpr}
          </div>
          <div className="grid grid-cols-4 gap-1.5 flex-1">
            {keys.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => handleCalcPress(k)}
                className={`rounded-lg font-mono text-base font-semibold cursor-pointer ${
                  k === '='
                    ? 'bg-sky-600 hover:bg-sky-500 text-white'
                    : k === 'C'
                      ? 'bg-red-800/70 hover:bg-red-700 text-white'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
      );
    }

    // --- CALENDAR ---
    if (win.app === 'calendar') {
      const minsLeft = Math.max(0, Math.ceil((memory.meetingDeadlineSeconds - memory.elapsedSeconds) / 60));
      return (
        <div className="p-4 bg-[#171a21] h-full text-slate-100 text-xs space-y-3">
          <h3 className="text-sm font-bold text-white">Today</h3>
          <div className="rounded-lg bg-amber-500/15 border border-amber-500/35 p-3 space-y-1">
            <p className="font-semibold text-amber-300">Pitch meeting</p>
            <p className="text-slate-200">In about {minsLeft} min · Glass meeting room</p>
            <p className="text-slate-400">Richard, Elena, you</p>
          </div>
        </div>
      );
    }

    // --- TASKS ---
    return (
      <div className="p-4 bg-[#171a21] h-full text-slate-100 text-xs space-y-2.5 overflow-y-auto">
        <h3 className="text-sm font-bold text-white">Today's tasks</h3>
        {tasks.map((t) => (
          <div key={t.id} className="flex items-start gap-2 p-2 rounded bg-white/5 border border-white/10">
            <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${t.completed ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span className={t.completed ? 'line-through text-slate-400' : 'text-slate-100'}>{t.label}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-label="Your laptop"
      className="fixed inset-0 z-40 overflow-hidden select-none text-white"
      style={{
        background: currentWallpaper.bg,
        filter: `brightness(${brightness}%)`,
      }}
      onClick={() => setStartMenuOpen(false)}
    >
      {/* Desktop Icons Grid (Left Columns) */}
      <div className="absolute top-4 left-4 bottom-16 grid grid-flow-col grid-rows-6 gap-2 z-0">
        {desktopIcons.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              item.onClick();
            }}
            className="w-22 h-20 rounded-lg hover:bg-white/12 flex flex-col items-center justify-center gap-1.5 px-1 text-center transition-colors cursor-pointer"
          >
            <item.icon className={`w-7 h-7 ${item.color} drop-shadow`} />
            <span className="text-[11px] leading-tight text-white drop-shadow line-clamp-2">
              {item.label}
            </span>
          </button>
        ))}
      </div>

      {/* Real Draggable / Resizable / Minimizable / Maximizable Windows */}
      {windows.map((win) => {
        if (win.minimized) return null;
        const style: React.CSSProperties = win.maximized
          ? { top: 0, left: 0, width: '100%', height: 'calc(100% - 48px)', zIndex: win.zIndex }
          : { top: win.y, left: win.x, width: win.width, height: win.height, zIndex: win.zIndex };

        return (
          <section
            key={win.id}
            style={style}
            onMouseDown={() => focusWindow(win.id)}
            className="fixed flex flex-col bg-[#1b1e25] border border-white/18 rounded-xl shadow-2xl overflow-hidden"
          >
            {/* Draggable Title Bar */}
            <div
              onPointerDown={(e) => startDrag(e, win, 'move')}
              onDoubleClick={() => toggleMaximize(win.id)}
              className="h-9 bg-[#222631] border-b border-white/10 px-3 flex items-center justify-between cursor-move shrink-0"
            >
              <span className="text-xs font-semibold text-slate-100 truncate pr-3">{win.title}</span>
              <div
                className="flex items-center gap-1"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => toggleMinimize(win.id)}
                  aria-label={`Minimize ${win.title}`}
                  className="w-7 h-7 rounded hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleMaximize(win.id)}
                  aria-label={`Maximize ${win.title}`}
                  className="w-7 h-7 rounded hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  {win.maximized ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => closeWindow(win.id)}
                  aria-label={`Close ${win.title}`}
                  className="w-7 h-7 rounded hover:bg-red-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Window Content */}
            <div className="flex-1 min-h-0 overflow-hidden">{renderWindowBody(win)}</div>

            {/* Bottom-Right Resize Grip */}
            {!win.maximized && (
              <div
                onPointerDown={(e) => startDrag(e, win, 'resize')}
                title="Drag to resize window"
                className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize"
              />
            )}
          </section>
        );
      })}

      {/* Start Menu */}
      {startMenuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-14 left-1/2 -translate-x-1/2 z-[100] w-[min(92vw,460px)] bg-[#1b1f29]/96 border border-white/18 rounded-2xl shadow-2xl p-4 space-y-4"
        >
          <div className="flex items-center gap-2 bg-black/40 border border-white/15 rounded-lg px-3 py-2">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for apps and files"
              aria-label="Search"
              className="flex-1 bg-transparent text-xs text-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {startItems
              .filter((d) => !searchQuery.trim() || d.label.toLowerCase().includes(searchQuery.toLowerCase()))
              .map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="p-2 rounded-lg hover:bg-white/10 flex flex-col items-center gap-1 text-center cursor-pointer"
                >
                  <item.icon className={`w-5 h-5 ${item.color}`} />
                  <span className="text-[11px] truncate w-full">{item.label}</span>
                </button>
              ))}
          </div>

          <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-400" />
              <span className="text-[11px] text-slate-300">{pcId === 'desk' ? 'Intern' : 'Alex Rivera'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onLockPc(pcId)}
                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] cursor-pointer"
              >
                Lock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game controls, kept apart from the Windows taskbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-3 right-3 z-[120] flex items-center gap-1.5 rounded-full bg-black/55 border border-white/15 p-1 shadow-lg"
      >
        {pcId === 'desk' && laptopState === 'desk' && (
          <button
            type="button"
            onClick={onPickUpLaptop}
            className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Laptop className="w-3.5 h-3.5" />
            <span>Carry laptop</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>{pcId === 'desk' ? 'Close laptop' : 'Step away from PC'}</span>
        </button>
      </div>

      {/* Windows 11 Taskbar */}
      <footer
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-0 inset-x-0 h-12 bg-[#14171f]/95 border-t border-white/15 px-3 flex items-center justify-between z-[110]"
      >
        <div className="w-24 shrink-0" aria-hidden="true" />

        {/* Center Start + Open/Minimized Window Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-[55vw]">
          <button
            type="button"
            onClick={() => setStartMenuOpen((v) => !v)}
            aria-label="Windows Start Menu"
            className="w-9 h-9 rounded-lg hover:bg-white/12 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <div className="grid grid-cols-2 gap-0.5 w-4 h-4">
              <span className="bg-sky-400 rounded-[1px]" />
              <span className="bg-sky-400 rounded-[1px]" />
              <span className="bg-sky-400 rounded-[1px]" />
              <span className="bg-sky-400 rounded-[1px]" />
            </div>
          </button>

          {windows.map((win) => (
            <button
              key={win.id}
              type="button"
              onClick={() => (win.minimized ? focusWindow(win.id) : toggleMinimize(win.id))}
              className={`px-2.5 h-8 rounded-lg text-[11px] font-medium max-w-[140px] truncate border cursor-pointer ${
                win.minimized
                  ? 'bg-white/5 border-white/10 text-slate-400'
                  : 'bg-sky-600/30 border-sky-400/40 text-white'
              }`}
            >
              {win.title}
            </button>
          ))}
        </div>

        {/* System Tray (VPN / Wi-Fi / Clock) */}
        <div className="flex items-center gap-2.5 text-[11px] text-slate-300">
          <button
            type="button"
            onClick={() => {
              setSettingsTab('network');
              openApp('settings');
            }}
            className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-white/10 cursor-pointer"
            title="Network"
          >
            <Wifi className={`w-3.5 h-3.5 ${wifiOn ? 'text-sky-300' : 'text-slate-500'}`} />
            <span className="hidden sm:inline font-mono text-[10px]">
              {vpnOn ? 'VPN' : 'Local'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => openApp('tasks')}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            aria-label="Today's tasks"
          >
            <ClipboardList className="w-3.5 h-3.5 text-amber-300" />
          </button>
          <div className="text-right leading-tight font-mono text-[10px]">
            <div>{(() => {
              const mins = 9 * 60 + Math.floor(memory.elapsedSeconds / 60);
              const h = Math.floor(mins / 60);
              return `${((h + 11) % 12) + 1}:${String(mins % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
            })()}</div>
            <div className="text-slate-400">Day 1</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
