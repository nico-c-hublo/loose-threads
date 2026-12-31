// What a card says, cut into what the page can lay out. Cards are Markdown: only what they often use is shown
// as such, the rest as it is written.

export type Block =
  | { is: "text"; text: string }
  | { is: "list"; items: string[] }
  | { is: "code"; text: string };

export function blocksOf(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let fenced = false,
    goesOn = false; // whether the line can belong to the last block
  for (const line of lines) {
    const last = goesOn ? blocks.at(-1) : undefined,
      item = /^\s*[-*] +(.*)$/.exec(line)?.[1],
      text = line.trim();
    if (/^(```|~~~)/.test(text)) {
      fenced = !fenced;
      goesOn = fenced;
      if (fenced) blocks.push({ is: "code", text: "" });
    } else if (fenced && last?.is === "code") last.text += last.text ? `\n${line}` : line;
    else if (!text) goesOn = false;
    else {
      goesOn = true;
      if (item !== undefined) {
        if (last?.is === "list") last.items.push(item);
        else blocks.push({ is: "list", items: [item] });
      } else if (last?.is === "list") last.items.push(`${last.items.pop()} ${text}`);
      else if (last?.is === "text") last.text += ` ${text}`;
      else blocks.push({ is: "text", text });
    }
  }
  return blocks;
}

export type Span = { is: "text" | "code" | "link"; text: string };
// `code` between backticks, and addresses.
export const spansOf = (text: string): Span[] =>
  text
    .split(/(`[^`]+`|https?:\/\/[^\s<>`]*[^\s<>`.,;:!?)»])/)
    .filter(Boolean)
    .map((part) =>
      /^`[^`]+`$/.test(part)
        ? { is: "code", text: part.slice(1, -1) }
        : { is: /^https?:\/\/./.test(part) ? "link" : "text", text: part },
    );
// Where nothing can be laid out: in a message, or for those who don't see the page.
export const unmarked = (text: string): string =>
  spansOf(text)
    .map((span) => span.text)
    .join("");
