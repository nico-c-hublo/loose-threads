// The words of the page, in the notebook's language, and how it writes a day.
import { createContext, useContext } from "react";
import { noon } from "../../src/dates.ts";
import { isLang, stringsFor } from "../../src/strings/index.ts";
import type { Lang } from "../../src/strings/index.ts";

export const Words = createContext(stringsFor("en"));
export const useWords = () => useContext(Words);
// The first language of the browser that the page speaks. `languages` are such as fr-CA, the one that is preferred first.
export const langOfReader = (languages: readonly string[]): Lang =>
  languages.map((one) => one.toLowerCase().split("-")[0]).find(isLang) ?? "en";
export function useDay(): (day: string) => string {
  const { locale } = useWords().panel;
  return (day) => noon(day).toLocaleDateString(locale, { day: "numeric", month: "short" });
}
