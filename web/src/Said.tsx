// Text from a card.
import { blocksOf, spansOf } from "./blocks.ts";

export function Said({ text }: { text: string }) {
  return spansOf(text).map((span, n) => {
    if (span.is !== "link")
      return span.is === "code" ? <code key={n}>{span.text}</code> : span.text;
    // Its name could say anything: where it leads is one glance away.
    const { to, text: name } = span;
    return (
      <a key={n} href={to} title={to === name ? undefined : to} target="_blank" rel="noreferrer">
        {name}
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
