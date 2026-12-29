// The words that say which card the session is on, null when it is on none.
export type OnCard = string | null;

declare module "claude-code" {
  interface PluginState {
    "loose-threads": { onCard: OnCard };
  }
}
