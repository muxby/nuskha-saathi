import type { Medication, Schedule } from "@/lib/api";

/**
 * Urdu-script dose sentence built from the structured schedule.
 *
 * The backend voice script is Roman Urdu for the speech vendors. Patients who
 * read Urdu read it in Urdu script, so the card composes the same facts from
 * the verified schedule. Brand names stay in Latin letters and numbers stay as
 * Western digits, matching the strip in the patient's hand.
 */
const SLOT_UR = { morning: "صبح", afternoon: "دوپہر", night: "رات" } as const;
const SLOT_EN = { morning: "morning", afternoon: "afternoon", night: "night" } as const;

const URDU_COUNTS: Record<number, string> = {
  0.5: "آدھی",
  1: "ایک",
  1.5: "ڈیڑھ",
  2: "دو",
  3: "تین",
  4: "چار",
  5: "پانچ",
  7: "سات",
  10: "دس",
  14: "چودہ",
};

const MEAL_UR: Record<Schedule["meal_timing"], string> = {
  before_food: "کھانے سے پہلے",
  after_food: "کھانے کے بعد",
  any: "",
};
const MEAL_EN: Record<Schedule["meal_timing"], string> = {
  before_food: "before food",
  after_food: "after food",
  any: "",
};

type Slot = keyof typeof SLOT_UR;
const SLOTS: Slot[] = ["morning", "afternoon", "night"];

function activeSlots(schedule: Schedule): Array<[Slot, number]> {
  return SLOTS.flatMap((slot) => {
    const qty = schedule[slot];
    return typeof qty === "number" && Number.isFinite(qty) && qty > 0
      ? [[slot, qty] as [Slot, number]]
      : [];
  });
}

function qtyLabel(qty: number): string {
  if (qty === 0.5) return "½";
  return String(Math.round(qty * 100) / 100);
}

/** "صبح 1، رات 1 — کھانے کے بعد — 5 دن". Empty when timing is unknown. */
export function urduDoseLine(schedule: Schedule | null | undefined): string {
  if (!schedule) return "";
  const slots = activeSlots(schedule);
  if (!slots.length) return "";
  const parts = [slots.map(([slot, qty]) => `${SLOT_UR[slot]} ${qtyLabel(qty)}`).join("، ")];
  if (MEAL_UR[schedule.meal_timing]) parts.push(MEAL_UR[schedule.meal_timing]);
  if (schedule.duration_days && schedule.duration_days > 0) {
    parts.push(`${Math.round(schedule.duration_days)} دن`);
  }
  return parts.join(" — ");
}

/** "Morning 1, night 1 — after food — 5 days". Empty when timing is unknown. */
export function englishDoseLine(schedule: Schedule | null | undefined): string {
  if (!schedule) return "";
  const slots = activeSlots(schedule);
  if (!slots.length) return "";
  const text = slots.map(([slot, qty]) => `${SLOT_EN[slot]} ${qtyLabel(qty)}`).join(", ");
  const parts = [text.charAt(0).toUpperCase() + text.slice(1)];
  if (MEAL_EN[schedule.meal_timing]) parts.push(MEAL_EN[schedule.meal_timing]);
  if (schedule.duration_days && schedule.duration_days > 0) {
    const days = Math.round(schedule.duration_days);
    parts.push(days === 1 ? "1 day" : `${days} days`);
  }
  return parts.join(" — ");
}

export function doseLine(schedule: Schedule | null | undefined, lang: "en" | "ur"): string {
  return lang === "ur" ? urduDoseLine(schedule) : englishDoseLine(schedule);
}

function spokenUrduCount(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return URDU_COUNTS[rounded] ?? String(rounded);
}

/**
 * Build a warm, caring ~10-second Urdu explanation for a single verified medicine
 * naming the medicine, exact dose, time slots, food timing, and duration.
 */
export function caringUrduSpeech(med: Medication): string {
  if (med.status !== "VERIFIED" || !med.brand_matched) return "";
  const greeting = "السلام علیکم، برائے مہربانی اپنی صحت کا خیال رکھیں اور دوا وقت پر لیں۔";
  const strength =
    med.strength_mg != null
      ? ` ${Math.round(med.strength_mg * 100) / 100} ملی گرام`
      : "";
  const identity = `آپ کی دوا ${med.brand_matched}${strength} ہے۔`;

  const schedule = med.schedule;
  const slots = schedule ? activeSlots(schedule) : [];
  if (!slots.length) {
    return `${greeting} ${identity} برائے مہربانی یہ دوا اپنے ڈاکٹر کی ہدایت کے مطابق باقاعدگی سے لیں۔`;
  }

  const isNonTablet = /(gum paint|gel|cream|ointment|lotion|drop|spray|mouthwash|rinse|syp|syrup|ml)/i.test(
    med.raw_text || "",
  );
  const whenParts = isNonTablet
    ? slots.map(([slot]) => SLOT_UR[slot])
    : slots.map(
        ([slot, qty]) =>
          `${SLOT_UR[slot]} ${spokenUrduCount(qty)} ${qty > 1 ? "گولیاں" : "گولی"}`,
      );
  const whenText = whenParts.join(" اور ");
  const mealText = schedule?.meal_timing
    ? MEAL_UR[schedule.meal_timing]
    : "";
  const days =
    schedule?.duration_days && schedule.duration_days > 0
      ? `${spokenUrduCount(Math.round(schedule.duration_days))} دن تک `
      : "";
  const action = isNonTablet
    ? "ڈاکٹر کی ہدایت کے مطابق استعمال کریں۔"
    : "سادہ پانی کے ساتھ باقاعدگی سے لیں۔";
  const instruction = isNonTablet
    ? `اسے ${whenText}${mealText ? `، ${mealText}` : ""} ${days}${action}`
    : `اس کی ${whenText}${mealText ? `، ${mealText}` : ""} ${days}${action}`;

  return `${greeting} ${identity} ${instruction}`.replace(/\s+/g, " ").trim();
}
