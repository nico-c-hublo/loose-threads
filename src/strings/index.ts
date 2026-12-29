// What the panel, the CLI and the mod say, one table per language. Cards are written in whatever language you like; only
// their headings are fixed. The mod uses this module too, and has no Node.
import { isText } from "../json.ts";
import { en } from "./en.ts";
import type { Strings } from "./en.ts";
import { fr } from "./fr.ts";

const TABLES = { en, fr } satisfies Record<string, Strings>;
export type Lang = keyof typeof TABLES;
export type PanelStrings = Strings["panel"];
export type CliStrings = Strings["cli"];

const isLang = (json: unknown): json is Lang => isText(json) && Object.hasOwn(TABLES, json);
export const langOf = (json: unknown): Lang => (isLang(json) ? json : "en");
export const stringsFor = (lang: Lang): Strings => TABLES[lang];
