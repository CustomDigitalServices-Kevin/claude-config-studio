import { answersSchema, type Answers } from "../types";

/**
 * Persistance locale des reponses du wizard (autosave + rechargement).
 * Format stocke : { version, answers }. La version permet d'invalider un ancien
 * schema. Toute lecture passe par answersSchema : un payload corrompu ou d'une
 * version inconnue retourne null (aucune exception ne remonte a l'UI).
 */

export const STORAGE_KEY = "ccs:answers:v1";
const STORAGE_VERSION = 1;

interface StoredAnswers {
  version: number;
  answers: Answers;
}

export function saveAnswers(answers: Answers, storage?: Storage): boolean {
  try {
    const payload: StoredAnswers = { version: STORAGE_VERSION, answers };
    (storage ?? window.localStorage).setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.error("[persist] saveAnswers failed", err);
    return false;
  }
}

/** Relit les reponses. Retourne null si absent, corrompu, version inconnue, ou schema invalide. */
export function loadAnswers(storage?: Storage): Answers | null {
  try {
    const raw = (storage ?? window.localStorage).getItem(STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (record.version !== STORAGE_VERSION) {
      return null;
    }
    const result = answersSchema.safeParse(record.answers);
    return result.success ? result.data : null;
  } catch (err) {
    console.error("[persist] loadAnswers failed", err);
    return null;
  }
}

/** Efface les reponses persistees. Echec silencieux logue en console. */
export function clearAnswers(storage?: Storage): void {
  try {
    (storage ?? window.localStorage).removeItem(STORAGE_KEY);
  } catch (err) {
    console.error("[persist] clearAnswers failed", err);
  }
}
