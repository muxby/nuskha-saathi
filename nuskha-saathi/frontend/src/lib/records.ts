import {
  isScanResult,
  type CabinetItem,
  type SavedReminderItem,
  type ScanResult,
} from "./api";

export type SavedPrescription = { savedAt: string; scan: ScanResult };

const KEY = "nuskha-prescriptions-v1";
const CABINET_KEY = "nuskha-cabinet-v1";
const REMINDERS_KEY = "nuskha-reminders-v1";
const PATIENT_KEY = "nuskha-patient-id-v1";

export function readRecords(): SavedPrescription[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (r): r is SavedPrescription =>
          r &&
          typeof r.savedAt === "string" &&
          !Number.isNaN(Date.parse(r.savedAt)) &&
          isScanResult(r.scan),
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function writeRecords(records: SavedPrescription[]) {
  localStorage.setItem(KEY, JSON.stringify(records.slice(0, 20)));
}

export function readLocalCabinet(): CabinetItem[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(CABINET_KEY) || "[]");
    if (!Array.isArray(data)) return [];
    return data.filter(
      (item): item is CabinetItem =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.brand_name === "string",
    );
  } catch {
    return [];
  }
}

export function writeLocalCabinet(items: CabinetItem[]) {
  try {
    localStorage.setItem(CABINET_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {}
}

export function getPatientId(): string {
  try {
    const existing = localStorage.getItem(PATIENT_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) return existing;
    const created = `pk-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(PATIENT_KEY, created);
    return created;
  } catch {
    return "anonymous";
  }
}

const DELETED_REMINDERS_KEY = "nuskha-deleted-reminders-v1";

function readDeletedReminderIds(): Set<string> {
  try {
    const raw: unknown = JSON.parse(
      localStorage.getItem(DELETED_REMINDERS_KEY) || "[]",
    );
    if (!Array.isArray(raw)) return new Set();
    return new Set(raw.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

export function markReminderDeletedLocally(id: string) {
  try {
    const next = Array.from(readDeletedReminderIds());
    if (!next.includes(id)) next.unshift(id);
    localStorage.setItem(DELETED_REMINDERS_KEY, JSON.stringify(next.slice(0, 60)));
  } catch {}
}

export function readLocalReminders(): SavedReminderItem[] {
  try {
    const data: unknown = JSON.parse(
      localStorage.getItem(REMINDERS_KEY) || "[]",
    );
    if (!Array.isArray(data)) return [];
    const deleted = readDeletedReminderIds();
    return data.filter(
      (item): item is SavedReminderItem =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.brand_name === "string" &&
        !deleted.has(item.id),
    );
  } catch {
    return [];
  }
}

export function writeLocalReminders(items: SavedReminderItem[]) {
  try {
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {}
}

export function mergeReminders(
  remote: SavedReminderItem[],
  local: SavedReminderItem[],
): SavedReminderItem[] {
  const deleted = readDeletedReminderIds();
  const byId = new Map<string, SavedReminderItem>();
  for (const item of local) {
    if (!deleted.has(item.id)) byId.set(item.id, item);
  }
  for (const item of remote) {
    if (deleted.has(item.id)) continue;
    const existing = byId.get(item.id);
    // Preserve local TAKEN status if remote came from an un-updated serverless container
    if (existing && existing.status === "TAKEN" && item.status !== "TAKEN") {
      byId.set(item.id, {
        ...item,
        status: existing.status,
        adherence_reply: existing.adherence_reply || item.adherence_reply,
        updated_at: existing.updated_at,
      });
    } else {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (a.preferred_time || "08:00").localeCompare(b.preferred_time || "08:00"),
  );
}
