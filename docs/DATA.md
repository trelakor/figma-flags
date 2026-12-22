# Using the data

[`flags.json`](../flags.json) is the whole catalog, at a stable address:

```
https://raw.githubusercontent.com/trelakor/figma-flags/main/flags.json
```

```jsonc
{
  "updated": "2026-12-21",          // the last day anything changed
  "release": "ce9f2f9…",            // Figma's release then
  "counts": { "active": 2082, "removed": 0, "described": 2082, "experiments": { "active": 66, "removed": 0, "described": 66 } },
  "areas": [{ "id": "canvas", "name": "Canvas & editing" }, …],
  "flags": {
    "ui3p_collab_tool_shortcuts_in_fd": {
      "title": "Collab tool shortcuts in Figma Design",
      "description": "Adds keyboard shortcuts for the collaboration tools in the Figma Design toolbar. Takes effect after a page refresh.",
      "area": "canvas",             // one of `areas`
      "confidence": "medium",       // high: the code shows it; medium: it points to it; low: only the name
      "basis": "code",              // code: in Figma's JavaScript; engine: only in its canvas engine (WebAssembly); name: in neither
      "source": "ai",               // ai, or human for one written by hand
      "added": "2026-12-21",        // first seen
      "removed": "2027-01-04"       // only once Figma stops sending it
    }
  },
  "experiments": {
    "gm-2026q4-xp-linkonprocheckout": {
      "title": "…",                 // what's being tried
      "description": "…",           // what the accounts in it get that others don't
      "area": "billing",
      "confidence": "high",
      "basis": "code",
      "parts": {                    // the values it sets, as the code reads them
        "enable_link": {
          "type": "boolean",        // boolean, string, number, or null when the code doesn't show it
          "default": false,         // what the code takes when Figma sends no value, if it shows
          "title": "…",             // for each part but an on/off `enabled`,
          "description": "…",       // which is the experiment itself
          "options": [{ "value": "banner", "title": "Banner" }, …]
        }                           // for text and numbers: the values the code knows, or [] when it takes any
      },
      "source": "ai",
      "added": "2026-12-21"         // and `removed`, as for flags
    }
  }
}
```

A flag or experiment not described yet has `null` for its title, description and area.
