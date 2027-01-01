// What goes with every answer of the server. This module has no Node: a phone keeps its page with these, so what builds
// that page has to know when they change.

// The page runs nothing but its own files, and no other page can show it to have it clicked unseen.
export const HEADERS = {
  "content-security-policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "cache-control": "no-cache",
};
