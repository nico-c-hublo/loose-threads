// The words that say which card the session is on, null when it is on none.
export type OnCard = string | null;

declare module "claude-code" {
  interface PluginState {
    "loose-threads": { onCard: OnCard };
  }
  // What Claude gives the tools, which hooks/tools.ts checks all the same.
  interface McpToolInputs {
    "mcp__loose-threads__read_card": { card?: string };
    "mcp__loose-threads__add_to_card": {
      card?: string;
      tasks?: string[];
      step?: string;
      facts?: string[];
    };
    "mcp__loose-threads__correct_card": { card?: string; from: string; to: string };
    "mcp__loose-threads__close_on_card": {
      card?: string;
      as: "done" | "aside";
      tasks?: string[];
      steps?: string[];
      thread?: boolean;
      why: string;
    };
  }
}
