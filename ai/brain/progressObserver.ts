import type { RawProgressSnapshot } from "./types.ts";

/**
 * Translates raw intern telemetry into approximate, non-intentional human "glance"
 * impressions so staff NPCs (Boss, Manager, Sales Colleague) react naturally without
 * ever reciting exact counters like "You only made 4 calls" or "0 CRM entries".
 */
export function observeProgressImpressions(
  characterId: string,
  progress: RawProgressSnapshot,
): string[] {
  const impressions: string[] = [];
  const waitSec = progress.visitorWaitSecondsByCharacter?.[characterId] ?? 0;

  // Walk-in / phone customers do NOT spy on internal office metrics!
  if (characterId === "customer-bakery") {
    if (waitSec >= 18) {
      impressions.push("You have been sitting in the visitor chair waiting for quite a while and feel mildly ignored.");
    } else if (progress.walkInsBooked.bakery) {
      impressions.push("You liked how polite they sounded on the phone and walked into their office to discuss your bakery.");
    }
    return impressions;
  }

  if (characterId === "customer-cafe") {
    if (waitSec >= 16) {
      impressions.push("You have been waiting impatiently at their desk while your cafe Wi-Fi is still broken.");
    } else if (progress.walkInsBooked.cafe) {
      impressions.push("You jogged over to their office right after the quick phone call because they sounded sharp.");
    }
    return impressions;
  }

  if (characterId === "customer-furniture") {
    if (progress.furnitureDealHeard) {
      impressions.push("You already laid out your RM 5,000 condo-lift sofa demand harshly over the phone.");
    }
    return impressions;
  }

  if (characterId === "agency") {
    if (progress.agencyDirectoryUnlocked) {
      impressions.push("You already sent them the second batch of fresh phone numbers earlier.");
    } else if (progress.leadsRejected > 0) {
      impressions.push("They sound slightly beaten up from cold-calling their first batch of tough local shops.");
    }
    return impressions;
  }

  // Internal staff (boss, manager, sales) get approximate "non-intentional glance" observations
  const isStaff = characterId === "boss" || characterId === "manager" || characterId === "sales";
  if (!isStaff) return impressions;

  if (progress.role === "sales") {
    if (progress.leadsCalled === 0) {
      impressions.push("Glancing over, they look like they haven't even picked up the desk phone to start calling yet.");
    } else if (progress.leadsCalled <= 6 && progress.leadsRejected >= 2 && !progress.agencyDirectoryUnlocked) {
      impressions.push("You noticed from afar they only dialed a tiny handful of numbers so far and kept getting rejected.");
    } else if (!progress.agencyDirectoryUnlocked && progress.leadsCalled > 6) {
      impressions.push("They have been slogging through the rough initial phone list and haven't asked Apex Agency for fresh leads yet.");
    } else if (progress.agencyDirectoryUnlocked && !progress.walkInsBooked.bakery && !progress.walkInsBooked.cafe && !progress.furnitureDealHeard) {
      impressions.push("They seem to have gotten a fresh list of contacts, though no shop owner has agreed to walk in or commit yet.");
    }

    if (progress.walkInsBooked.bakery && progress.walkInsBooked.cafe && progress.furnitureDealHeard) {
      impressions.push("From what you casually noticed, business looks lively—a couple of real shop owners agreed to drop by and they even spoke to that loud furniture boss.");
    } else if (progress.walkInsBooked.bakery || progress.walkInsBooked.cafe || progress.furnitureDealHeard) {
      impressions.push("You caught wind that at least one real buyer actually showed genuine interest.");
    }
  } else {
    // Product Analyst role
    if (!progress.pcUnlockedDesk && !progress.clientRequestsRead) {
      impressions.push("Glancing over, their work laptop looks completely untouched and dark.");
    } else if (!progress.clientRequestsRead) {
      impressions.push("They opened their laptop, though it doesn't look like they read through the client requests file properly yet.");
    } else {
      impressions.push("They seem to have opened up the client stories and started sizing up what the shops want.");
    }
  }

  if (progress.notesCharCount < 15 && progress.elapsedSeconds > 120) {
    impressions.push("Their desk/notes look pretty bare—doesn't seem like they wrote much down yet.");
  } else if (progress.notesCharCount >= 60) {
    impressions.push("They appear to have been busy jotting down proper notes on their laptop.");
  }

  // Meeting deadline & laptop state observations
  const lateSeconds = progress.elapsedSeconds - progress.meetingDeadlineSeconds;
  if (progress.meetingStarted && progress.laptopState !== "meeting_table" && (characterId === "boss" || characterId === "manager")) {
    if (lateSeconds >= 60) {
      impressions.push("The pitch meeting started well over a minute ago and they STILL haven't brought their laptop into the left glass room.");
    } else {
      impressions.push("The meeting time already started and everyone is waiting in the glass room while they are still lingering outside.");
    }
  } else if (!progress.meetingStarted && lateSeconds >= -120 && lateSeconds < 0) {
    impressions.push("The 20-minute pitch meeting is coming up very soon.");
  }

  if (progress.laptopState === "meeting_table" && progress.meetingExchangeCount > 0) {
    impressions.push("Their laptop is plugged into the meeting room screen and they are actively pitching.");
  }

  return impressions;
}
