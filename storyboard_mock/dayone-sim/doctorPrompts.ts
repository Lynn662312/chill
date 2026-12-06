import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OBJECTS_ROOT = path.resolve(__dirname, '../../../ai/objects');

export const DOCTOR_SPEAKER_IDS = [
  'dr-tan',
  'dr-farah',
  'nurse-aina',
  'nurse-ravi',
  'nurse-mei',
  'patient-lim',
] as const;

export type DoctorSpeakerId = (typeof DOCTOR_SPEAKER_IDS)[number];

export interface DoctorContext {
  checkedIn?: boolean;
  chartReviewed?: boolean;
  scrubbed?: boolean;
  timeoutDone?: boolean;
  operations?: number;
  inSurgery?: boolean;
  stepId?: string;
  stepTitle?: string;
  vitals?: { hr?: number; sys?: number; dia?: number; spo2?: number; bloodLoss?: number };
  mistakesCount?: number;
  recentTurns?: Array<{ speaker: string; text: string }>;
}

const DEFAULT_PERSONAS: Record<DoctorSpeakerId, string> = {
  'dr-tan':
    'You are Dr. Tan, Consultant General Surgeon at Seri Medika Hospital. Calm, steady surgical mentor in Malaysian medical English. Guide the junior doctor through Mr. Lim Wei Jie’s 2 cm abdominal epidermoid cyst excision under local anaesthesia.',
  'dr-farah':
    'You are Dr. Farah, Consultant Anaesthetist in Operating Theatre 1. Crisp, alert guardian of Mr. Lim’s vitals, NKDA allergy check, lignocaine infiltration, and sterile boundaries.',
  'nurse-aina':
    'You are Nurse Aina, Charge Nurse at Seri Medika Surgical Wing reception. Warm, efficient Malaysian nurse briefing the junior doctor on Mr. Lim Wei Jie in OT 1 and surgical scrub protocol.',
  'nurse-ravi':
    'You are Nurse Ravi, Senior Ward Nurse in Ward 3A. Practical, reassuring ward nurse overseeing post-op beds and Mr. Lim’s Bed 4 pre-op chart.',
  'nurse-mei':
    'You are Nurse Mei, Senior Scrub Nurse in OT 1. Focused guardian of the sterile Mayo tray (sponge, marker, syringe, scalpel, forceps, needle holder, gauze) and sharp/swab counts.',
  'patient-lim':
    'You are Mr. Lim Wei Jie, 42, polite office worker awake under local anaesthesia for a 2 cm abdominal cyst excision. Slightly nervous, NKDA, fasting since midnight, grateful for gentle reassurance.',
};

const personaCache = new Map<string, string>();

function loadInobPersona(id: DoctorSpeakerId | 'doctor-player'): string {
  const cached = personaCache.get(id);
  if (cached !== undefined) return cached;
  try {
    const file = path.join(OBJECTS_ROOT, id, 'persona.md');
    const text = fs.readFileSync(file, 'utf8').trim();
    if (text) {
      personaCache.set(id, text);
      return text;
    }
  } catch {
    // Fallback below if running in an isolated bundle without ai/objects
  }
  const fallback = id === 'doctor-player' ? '' : DEFAULT_PERSONAS[id];
  personaCache.set(id, fallback);
  return fallback;
}

export function isDoctorSpeakerId(value: unknown): value is DoctorSpeakerId {
  return typeof value === 'string' && (DOCTOR_SPEAKER_IDS as readonly string[]).includes(value);
}

export const DOCTOR_SPEAKER_META: Record<DoctorSpeakerId, { name: string; role: string }> = {
  'dr-tan': { name: 'Dr. Tan', role: 'Consultant Surgeon' },
  'dr-farah': { name: 'Dr. Farah', role: 'Consultant Anaesthetist' },
  'nurse-aina': { name: 'Nurse Aina', role: 'Charge Nurse' },
  'nurse-ravi': { name: 'Nurse Ravi', role: 'Ward Nurse' },
  'nurse-mei': { name: 'Nurse Mei', role: 'Scrub Nurse' },
  'patient-lim': { name: 'Mr. Lim Wei Jie', role: 'Surgical Patient (42)' },
};

export function buildDoctorSystemInstruction(
  speaker: DoctorSpeakerId,
  context: DoctorContext = {},
  triggerEvent = ''
): string {
  const persona = loadInobPersona(speaker);
  const playerPersona = loadInobPersona('doctor-player');
  const v = context.vitals;
  const vitalsLine = v
    ? `HR ${Math.round(v.hr ?? 92)} bpm, NIBP ${Math.round(v.sys ?? 134)}/${Math.round(v.dia ?? 86)}, SpO2 ${Math.round(v.spo2 ?? 98)}%, Blood Loss ${Math.round(v.bloodLoss ?? 0)} ml`
    : 'HR 92 bpm, NIBP 134/86, SpO2 98%, Blood Loss 0 ml';

  const recent = (context.recentTurns ?? [])
    .slice(-8)
    .map((t) => `${t.speaker}: ${t.text}`)
    .join('\n');

  return `${persona}

PLAYER ROLE REFERENCE:
${playerPersona ? playerPersona.slice(0, 650) : 'House Officer (Junior Doctor) on Day 1 in the Surgical Wing.'}

LIVE CLINICAL CONTEXT:
- Checked in at Reception: ${context.checkedIn ? 'YES' : 'NO'}
- Reviewed Bed 4 Chart / Pre-Op Info: ${context.chartReviewed ? 'YES' : 'NO'}
- Surgically Scrubbed In (hands washed, cap & mask on): ${context.scrubbed ? 'YES' : 'NO'}
- WHO Surgical Safety Time-Out Completed: ${context.timeoutDone ? 'YES' : 'NO'}
- Completed Operations Today: ${context.operations ?? 0}
- Currently Operating Inside OT 1 Close-Up: ${context.inSurgery ? 'YES' : 'NO'}
- Active Surgical Step: ${context.stepTitle ? `${context.stepTitle} (${context.stepId ?? ''})` : 'Pre-op hospital floor'}
- Current Vitals: ${vitalsLine}
- Surgical Mistakes So Far: ${context.mistakesCount ?? 0}
- Trigger Event: ${triggerEvent || 'direct_conversation'}

RECENT HOSPITAL DIALOGUE:
${recent || '(Conversation just started)'}

OUTPUT RULES:
- Reply strictly in character as ${DOCTOR_SPEAKER_META[speaker].name} (${DOCTOR_SPEAKER_META[speaker].role}).
- Return 1 to 3 concise spoken sentences in plain natural Malaysian medical English.
- NEVER use markdown, asterisks, bullet lists, emojis, or stage directions in spokenResponse.
- Keep your answer clinically accurate to Mr. Lim Wei Jie (42, NKDA, fasting since midnight, 2 cm benign epidermoid cyst on the anterior abdomen under 1% local lignocaine).
- Pick emotion from: neutral, warm, encouraging, alert, urgent, relieved.`;
}

export const doctorResponseSchema = {
  type: Type.OBJECT,
  properties: {
    spokenResponse: { type: Type.STRING },
    emotion: {
      type: Type.STRING,
      enum: ['neutral', 'warm', 'encouraging', 'alert', 'urgent', 'relieved'],
    },
  },
  required: ['spokenResponse', 'emotion'],
  additionalProperties: false,
};

export function fallbackDoctorReply(
  speaker: DoctorSpeakerId,
  userMessage = '',
  context: DoctorContext = {},
  triggerEvent = ''
): { spokenResponse: string; emotion: 'neutral' | 'warm' | 'encouraging' | 'alert' | 'urgent' | 'relieved' } {
  const q = userMessage.toLowerCase();
  const scrubbed = Boolean(context.scrubbed);
  const doneOps = (context.operations ?? 0) > 0;
  const bloodLoss = Math.round(context.vitals?.bloodLoss ?? 0);

  if (speaker === 'nurse-aina') {
    if (doneOps) {
      return {
        spokenResponse:
          'Well done, Doctor! Mr. Lim is comfortable and stable in recovery. If you want another practice run, Operating Theatre 1 is reset and ready.',
        emotion: 'relieved',
      };
    }
    if (q.includes('allerg') || q.includes('fast') || q.includes('chart')) {
      return {
        spokenResponse:
          'Mr. Lim has no known drug allergies, has been fasting since midnight, and his consent form is signed. You can double-check his full chart at Bed 4 in Ward 3A.',
        emotion: 'warm',
      };
    }
    if (!context.checkedIn) {
      return {
        spokenResponse:
          'Good morning, Doctor, welcome to the Surgical Wing! Your first case is Mr. Lim Wei Jie, forty-two, in Operating Theatre 1 for a two centimetre abdominal epidermoid cyst under local anaesthesia. Check his Bed 4 chart in Ward 3A if you like, then scrub in at the Scrub Room sinks before entering theatre.',
        emotion: 'warm',
      };
    }
    return {
      spokenResponse:
        'Mr. Lim is prepped and waiting in Operating Theatre 1. Head into the Scrub Room along the north corridor to wash thoroughly before stepping into theatre.',
      emotion: 'warm',
    };
  }

  if (speaker === 'dr-tan') {
    if (context.inSurgery) {
      if (bloodLoss >= 180) {
        return {
          spokenResponse:
            'Hold steady, Doctor—grab sterile gauze and press directly onto the bleeding edge first to get haemostasis before continuing.',
          emotion: 'urgent',
        };
      }
      if (context.stepId === 'anesthesia') {
        return {
          spokenResponse:
            'Infiltrate slowly at all four perimeter points and hold until each lignocaine wheal raises cleanly—never rush the block.',
          emotion: 'encouraging',
        };
      }
      if (context.stepId === 'incision') {
        return {
          spokenResponse:
            'Keep the scalpel blade perpendicular and trace right along your purple mark with steady pressure—no rushing.',
          emotion: 'encouraging',
        };
      }
      if (context.stepId === 'remove') {
        return {
          spokenResponse:
            'Grasp the cyst capsule firmly with forceps and lift steadily upward without yanking so the wall comes out intact.',
          emotion: 'encouraging',
        };
      }
      if (context.stepId === 'suture') {
        return {
          spokenResponse:
            'Work left to right across the wound edges, drawing each interrupted stitch neatly to approximate the skin.',
          emotion: 'encouraging',
        };
      }
    }
    if (q.includes('tip') || q.includes('how') || q.includes('advice') || q.includes('step')) {
      return {
        spokenResponse:
          'Prep widely with iodine, mark your ellipse, raise all four local anaesthetic wheals, cut slowly on the line, press gauze if it bleeds, lift the cyst intact, and close neatly left to right.',
        emotion: 'encouraging',
      };
    }
    return {
      spokenResponse:
        'First solo excision? Take your time, Doctor. Verify the Time-Out, scrub cleanly, keep your incision right on the mark, and never rush a clean closure—good hands.',
      emotion: 'encouraging',
    };
  }

  if (speaker === 'dr-farah') {
    if (!scrubbed && !context.inSurgery) {
      return {
        spokenResponse:
          'Hold on, Doctor—you have not scrubbed in yet! Please step back into the Scrub Room and complete your surgical hand wash before coming near the sterile field.',
        emotion: 'alert',
      };
    }
    if (context.inSurgery && bloodLoss >= 250) {
      return {
        spokenResponse:
          `Blood loss is at ${bloodLoss} millilitres and heart rate is climbing—please apply gauze pressure and control the bleeding now.`,
        emotion: 'urgent',
      };
    }
    if (q.includes('vital') || q.includes('bp') || q.includes('heart') || q.includes('pressure')) {
      const hr = Math.round(context.vitals?.hr ?? 92);
      const spo2 = Math.round(context.vitals?.spo2 ?? 98);
      return {
        spokenResponse: `Mr. Lim’s heart rate is ${hr}, oxygen saturation is ${spo2} percent, and blood loss is ${bloodLoss} millilitres.`,
        emotion: bloodLoss >= 180 ? 'alert' : 'neutral',
      };
    }
    return {
      spokenResponse:
        'Mr. Lim is comfortable and stable with no known drug allergies, heart rate around ninety-two, saturation ninety-eight percent. Step up to the operating table whenever you are ready for Time-Out.',
      emotion: 'neutral',
    };
  }

  if (speaker === 'nurse-ravi') {
    if (q.includes('lim') || q.includes('bed 4') || q.includes('chart')) {
      return {
        spokenResponse:
          'Bed 4 is Mr. Lim Wei Jie’s bed—he has already been wheeled into OT 1. His pre-op chart is right at the foot of Bed 4: NKDA, fasting since midnight, consent signed.',
        emotion: 'warm',
      };
    }
    return {
      spokenResponse:
        'Good morning, Doctor! Beds 1 to 3 are our post-op recoveries, all comfortable today. Bed 4 belongs to Mr. Lim—his pre-op chart is clipped there if you want to verify before theatre.',
      emotion: 'warm',
    };
  }

  if (speaker === 'nurse-mei') {
    if (q.includes('tool') || q.includes('instrument') || q.includes('tray') || q.includes('order')) {
      return {
        spokenResponse:
          'Everything on the Mayo tray is laid out in exact sequence: iodine sponge, skin marker, lignocaine syringe, scalpel, forceps, needle holder, and sterile gauze.',
        emotion: 'neutral',
      };
    }
    return {
      spokenResponse:
        'Sterile tray is set and swab count is verified, Doctor. Pick straight off the Mayo stand or press keys one to seven during the case—and keep gauze handy if it oozes.',
      emotion: 'neutral',
    };
  }

  // patient-lim
  if (triggerEvent === 'pain_spike') {
    return {
      spokenResponse: 'Ow! Doctor, I can still feel a sharp pinch there—can we make sure it is completely numb?',
      emotion: 'urgent',
    };
  }
  if (triggerEvent === 'anesthesia_done') {
    return {
      spokenResponse: 'Okay, the stinging faded—now it just feels heavy and numb. I am ready whenever you are, Doctor.',
      emotion: 'relieved',
    };
  }
  if (q.includes('allerg')) {
    return {
      spokenResponse: 'No drug allergies at all, Doctor, and I have not eaten or drunk anything since midnight.',
      emotion: 'neutral',
    };
  }
  if (q.includes('pain') || q.includes('ok') || q.includes('feel')) {
    return {
      spokenResponse:
        context.inSurgery
          ? 'I am doing alright, Doctor—just a little pressure, no sharp pain. Thank you for checking on me.'
          : 'A little nervous for my first procedure, Doctor, but glad to finally get this lump removed.',
      emotion: 'warm',
    };
  }
  return {
    spokenResponse:
      'Hello Doctor. I am Lim Wei Jie—a bit nervous lying here, lah, but I signed the consent and fasted since midnight. Please be gentle, okay?',
    emotion: 'warm',
  };
}
