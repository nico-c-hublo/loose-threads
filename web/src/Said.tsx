// Text from a card.
import { blocksOf, spansOf } from "./blocks.ts";

export function Said({ text }: { text: string }) {
  return spansOf(text).map(({ is, text: part }, n) => {
    if (is === "code") return <code key={n}>{part}</code>;
    if (is === "text") return part;
    return (
      <a key={n} href={part} target="_blank" rel="noreferrer">
        {part}
      </a>
    );
  });
}

export function Lines({ lines }: { lines: string[] }) {
  return blocksOf(lines).map((block, n) => {
    switch (block.is) {
      case "text":
        return (
          <p key={n}>
            <Said text={block.text} />
          </p>
        );
      case "code":
        return <pre key={n}>{block.text}</pre>;
      case "list":
        return <Facts key={n} facts={block.items} />;
    }
  });
}

export function Facts({ facts }: { facts: string[] }) {
  return (
    <ul className="facts">
      {facts.map((fact, n) => (
        <li key={n}>
          <Said text={fact} />
        </li>
      ))}
    </ul>
  );
}
