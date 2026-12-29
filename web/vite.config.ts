import { defineConfig } from "vite";

export default defineConfig({
  build: {
    target: "es2024",
    assetsInlineLimit: 0, // the server lets the page load files, not data
    rolldownOptions: {
      onwarn(warning, warn) {
        // React Aria marks its files for servers that draw React, which this isn't.
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
});
