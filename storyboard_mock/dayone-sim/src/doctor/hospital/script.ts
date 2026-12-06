// What people say in the hospital, by interaction id and progress. Pure data + rules.
import type { HospitalProgress } from '../procedure/store';
import type { CharacterId, DressCode } from './characters';

export interface Dialog {
  speaker: string;
  role?: string;
  lines: string[];
  /** Progress to record when the dialog is closed. */
  effect?: Partial<HospitalProgress>;
}

/** Ward patients: bed number -> who lies there (character model) and what they say. */
export const WARD_PATIENTS: Record<number, { character: CharacterId; name: string; info: string; lines: string[] }> = {
  1: {
    character: 'customer-bakery',
    name: 'Mdm. Siti Aminah, 67',
    info: 'Total knee replacement, day 2',
    lines: ['Good morning, Doctor. The physio says I can try walking this afternoon. Is that true?', 'My knee feels much better than before the operation, alhamdulillah.'],
  },
  2: {
    character: 'customer-cafe',
    name: 'Ms. Priya Nair, 29',
    info: 'Laparoscopic appendicectomy, day 1',
    lines: ['Doctor, the pain is much less today. My sister is here to take care of me.', 'When can I eat proper food again? The porridge is getting boring.'],
  },
  3: {
    character: 'manager',
    name: 'Ms. Chen Mei Ling, 35',
    info: 'Laparoscopic cholecystectomy, day 1',
    lines: ['Hi Doctor. The small cuts are a bit sore, but I slept well.', 'The nurse says I might go home tomorrow if my blood tests are fine.'],
  },
};

/** The patient on the operating table. */
export const SURGICAL_PATIENT: { character: CharacterId; name: string } = { character: 'boss', name: 'Mr. Lim Wei Jie, 42' };
/**
 * Who plays the staff (engine NPC id -> character model + dress) and you. The team has six
 * character models, so faces are spread across rooms; theatre staff wear caps and masks.
 */
export const STAFF: Record<string, { character: CharacterId; dress: DressCode }> = {
  'nurse-aina': { character: 'sales', dress: { scrubs: '#3e9fb3' } },
  'nurse-ward': { character: 'boss', dress: { scrubs: '#3e9fb3' } },
  surgeon: { character: 'manager', dress: { scrubs: '#2f4f7a' } },
  anaesthetist: { character: 'customer-cafe', dress: { scrubs: '#3c8f72', capMask: true } },
  'scrub-nurse': { character: 'customer-bakery', dress: { scrubs: '#3c8f72', capMask: true } },
};
/** You: a junior doctor in ceil-blue scrubs (cap and mask once scrubbed in). */
export const PLAYER: { character: CharacterId; dress: DressCode } = { character: 'product-analyst', dress: { scrubs: '#6f9fc8' } };
/** Interaction id -> the NPC who speaks (to turn them towards you and gesture). */
export const SPEAKER_NPC: Record<string, string> = {
  'nurse-aina': 'nurse-aina', 'nurse-ravi': 'nurse-ward', 'dr-farah': 'anaesthetist', 'nurse-mei': 'scrub-nurse', 'dr-tan': 'surgeon',
};
/** Nurse Ravi's rounds in Ward 3A: [x, z] stops and the way he faces there (degrees). */
export const WARD_ROUND: { at: [number, number]; face: number }[] = [
  { at: [-6.0, -4.4], face: 160 },
  { at: [-11.3, -5.6], face: 180 },
  { at: [-8.7, -5.6], face: 180 },
];

/** Visitor standing at bed 2. */
export const VISITOR = { character: 'sales' as CharacterId, bed: 2, name: 'Ms. Aisyah' };

export function dialogFor(id: string, p: HospitalProgress): Dialog | null {
  switch (id) {
    case 'nurse-aina':
      if (p.operations > 0)
        return { speaker: 'Nurse Aina', role: 'Charge nurse', lines: ['Well done, Doctor! Mr. Lim is stable and on his way to recovery.', 'If you want more practice, OT 1 is still set up.'] };
      if (!p.checkedIn)
        return {
          speaker: 'Nurse Aina',
          role: 'Charge nurse',
          lines: [
            'Good morning, Doctor, and welcome to the Surgical Wing!',
            'Your first case is Mr. Lim Wei Jie, 42, in Operating Theatre 1: a 2 cm epidermoid cyst on the abdomen, to be excised under local anaesthesia.',
            'He is prepped and waiting in theatre. Go through the Scrub Room on the corridor and wash at the sinks first; the theatre door is inside the scrub room. Ward 3A is at the west end of the corridor if you want to see our other patients.',
          ],
          effect: { checkedIn: true },
        };
      return { speaker: 'Nurse Aina', role: 'Charge nurse', lines: ['Mr. Lim is waiting in OT 1. Scrub in first: the Scrub Room is on the corridor, and the theatre door is inside it.'] };

    case 'nurse-ravi':
      return { speaker: 'Nurse Ravi', role: 'Ward nurse', lines: ['These are our post-op patients in Ward 3A.', 'Bed 4 is Mr. Lim’s; he is in theatre now. His chart is on the end of the bed.'] };

    case 'dr-farah':
      if (!p.scrubbed)
        return { speaker: 'Dr. Farah', role: 'Anaesthetist', lines: ['Doctor, you haven’t scrubbed! Please go back to the scrub room and wash before you come near the sterile field.'] };
      return { speaker: 'Dr. Farah', role: 'Anaesthetist', lines: ['Mr. Lim is stable: heart rate 92, a little anxious. The local anaesthetic is on the tray.', 'Whenever you are ready, step up to the table.'] };

    case 'nurse-mei':
      return { speaker: 'Nurse Mei', role: 'Scrub nurse', lines: ['Instruments are laid out in order: iodine sponge, marker, syringe, scalpel, forceps, needle holder and gauze.'] };

    case 'dr-tan':
      return {
        speaker: 'Dr. Tan',
        role: 'Consultant surgeon',
        lines: ['First solo case? Take your time.', 'Keep the incision on your marked line, don’t rush the scalpel, and close from left to right. You’ll do fine.'],
      };

    case 'bed-4':
      return {
        speaker: 'Patient chart · Bed 4',
        lines: [
          `${SURGICAL_PATIENT.name}. Admitted for elective excision of a 2 cm epidermoid cyst, anterior abdominal wall.`,
          'Allergies: none known. Fasting since midnight. Consent signed. Now in Operating Theatre 1.',
        ],
      };

    default: {
      const bed = /^bed-(\d)$/.exec(id);
      if (bed && WARD_PATIENTS[+bed[1]]) {
        const pt = WARD_PATIENTS[+bed[1]];
        return { speaker: pt.name, role: pt.info, lines: pt.lines };
      }
      return null;
    }
  }
}

export const SCRUB_STEPS = ['Wet hands and forearms', 'Apply antiseptic (chlorhexidine)', 'Scrub nails, fingers and palms', 'Scrub up to the elbows', 'Rinse, hands above elbows'];

export function objectives(p: HospitalProgress) {
  return [
    { text: 'Report to Nurse Aina at the nurse station', done: p.checkedIn },
    { text: 'Scrub in at the sinks in the Scrub Room', done: p.scrubbed },
    { text: 'Operate on Mr. Lim (operating table, OT 1)', done: p.operations > 0 },
  ];
}
