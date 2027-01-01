import { defineConfig } from "vite";
import type { Rolldown } from "vite";

// React Aria and the icons mark their files for servers that draw React, which this isn't.
export const onwarn: NonNullable<Rolldown.InputOptions["onwarn"]> = (warning, warn) => {
  if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
};

export default defineConfig({
  build: {
    target: "es2024",
    assetsInlineLimit: 0, // the server lets the page load files, not data
    rolldownOptions: {
      onwarn,
    },
  },
});
