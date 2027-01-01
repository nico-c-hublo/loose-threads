// What the panel, the CLI and the mod say, one table per language. Cards are written in whatever language you like; only
// their headings are fixed. The mod uses this module too, and has no Node.
import type { Checked } from "../card.ts";
import { isText } from "../json.ts";
import type { SyncTrouble } from "../settings.ts";
import { en } from "./en.ts";
import type { Strings } from "./en.ts";
import { fr } from "./fr.ts";

export type { Strings };

const TABLES = { en, fr } satisfies Record<string, Strings>;
export type Lang = keyof typeof TABLES;
export type PanelStrings = Strings["panel"];
export type CliStrings = Strings["cli"];
export type WebStrings = Strings["web"];

// What each is called by those who speak it.
export const LANGS = { en: "English", fr: "Français" } as const satisfies Record<Lang, string>;
export const isLang = (json: unknown): json is Lang => isText(json) && Object.hasOwn(TABLES, json);
export const langOf = (json: unknown): Lang => (isLang(json) ? json : "en");
export const stringsFor = (lang: Lang): Strings => TABLES[lang];

// That a card's folder is no longer on the card's branch, and what to do about it.
export function driftText(
  { drift }: PanelStrings,
  branch: string,
  found: NonNullable<Checked>,
): string {
  if ("gone" in found) return drift.gone;
  if ("unknown" in found) return drift.unknown(found.unknown);
  return found.at ? drift.at(found.now, branch, found.at) : drift.now(found.now, branch);
}

// That the notebook isn't the same as on the other machines, since when and why. null when it is, or isn't meant to be.
export function syncText(
  { locale, notSynced, withoutRepository }: PanelStrings,
  trouble: SyncTrouble | null,
  home: string,
): string | null {
  if (!trouble) return null;
  if (trouble.is === "without repository") return withoutRepository(home);
  const since = trouble.since.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  return notSynced(since, trouble.why);
}
