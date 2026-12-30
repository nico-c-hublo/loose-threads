// Asking a model for one JSON object, on the session's own Claude plan.
import { fieldsOf } from "../src/json.ts";
import { MODEL_NAMES } from "../src/settings.ts";
import type { Model } from "../src/settings.ts";
import type { $ } from "./notebook.ts";

export const text = { type: "string" };
export const list = (type: string) => ({ type: "array", items: { type } });
export const shape = (properties: Record<string, unknown>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

// The head and the tail of a long text: the summary opens it, the question closes it.
export const excerpt = (s: string, size: number) =>
  s.length <= size ? s : `${s.slice(0, size / 2)}\n[…]\n${s.slice(-size / 2)}`;
export const numbered = (lines: string[]): string =>
  lines.map((line, i) => `${i + 1}. ${line}`).join("\n") || "(none)";

type Asked = { model: Model; system: string; schema: Record<string, unknown> };
export async function ask(
  $: $,
  { model, system, schema }: Asked,
  prompt: string,
): Promise<Record<string, unknown>> {
  const reply = await $.model.complete({
    model,
    system,
    schema,
    // A key pasted in the conversation must not end up in a file that stays.
    prompt: await $.session.redact(prompt),
    maxTokens: 800,
    timeoutMs: 45_000,
  });
  if (!reply.isAnswered) throw new Error(`${MODEL_NAMES[model]}: ${reply.reason}`);
  return fieldsOf(JSON.parse(reply.text.match(/\{[\s\S]*\}/)?.[0] ?? ""));
}
