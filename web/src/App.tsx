// The page: what the server tells of the notebook, or why it tells nothing.
import { useEffect } from "react";
import type { Snapshot } from "../../src/snapshot.ts";
import { stringsFor } from "../../src/strings/index.ts";
import { useConnection } from "./connection.ts";

function Notebook({ now, lost }: { now: Snapshot; lost: boolean }) {
  const { web } = stringsFor(now.lang);
  useEffect(() => {
    document.documentElement.lang = now.lang;
  }, [now.lang]);
  return (
    <>
      <header>
        <h1>Loose threads</h1>
        <p>{now.home}</p>
      </header>
      {lost && (
        <p className="notice" role="alert">
          {web.lost}
        </p>
      )}
      {now.trouble && <p className="notice">{now.trouble}</p>}
    </>
  );
}

export function App() {
  const { news, lost } = useConnection();
  if (!news) return null;
  if (!news.ok)
    return (
      <p className="notice" role="alert">
        {news.why}
      </p>
    );
  return <Notebook now={news.snapshot} lost={lost} />;
}
