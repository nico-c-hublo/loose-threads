// Where Claude Code keeps its transcripts: under projects/ in its configuration, in one folder for each
// folder that a session was started in, named after it.
import { join } from "node:path";
import type { AbsolutePath } from "./card.ts";

export const projectsOf = (claudeDir: AbsolutePath): string => join(claudeDir, "projects");
export const folderFor = (cwd: AbsolutePath): string => cwd.replace(/[^a-zA-Z0-9]/g, "-");
export const transcriptOf = (claudeDir: AbsolutePath, cwd: AbsolutePath, id: string): string => join(projectsOf(claudeDir), folderFor(cwd), `${id}.jsonl`);
