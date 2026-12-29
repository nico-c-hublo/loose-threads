// Where Claude Code keeps what the notebook reads, in its configuration. The transcripts are under projects/,
// in one folder for each folder that a session was started in, named after it.
import type { AbsolutePath } from "./card.ts";
import { inside } from "./paths.ts";

export const projectsOf = (claudeDir: AbsolutePath): AbsolutePath => inside(claudeDir, "projects");
export const openSessionsOf = (claudeDir: AbsolutePath): AbsolutePath =>
  inside(claudeDir, "sessions");
export const folderFor = (cwd: AbsolutePath): string => cwd.replace(/[^a-zA-Z0-9]/g, "-");
export const transcriptOf = (
  claudeDir: AbsolutePath,
  cwd: AbsolutePath,
  id: string,
): AbsolutePath => inside(projectsOf(claudeDir), folderFor(cwd), `${id}.jsonl`);
