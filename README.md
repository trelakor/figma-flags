# Figma flags

Every feature flag Figma sends and every experiment its editor runs, with a title and a description of what it does, kept up to date on its own.

Figma turns its features on and off per account with feature flags, many of them experiments it tries on some people first. It names them for its engineers, like `ui3p_collab_tool_shortcuts_in_fd`, and publishes nothing about them. This repository lists each one the way Chrome's `chrome://flags` page does: a title, what turning it on does, and the part of Figma it belongs to. [Ligma](https://github.com/trelakor/ligma) shows these in its Figma Flags settings.

Figma's experiments (A/B tests) are apart from its flags, and can turn a feature on whatever its flag says. They have [their own list](flags/experiments.md), named for what each one tries.

<!-- counts -->
2082 flags Figma sends now, 2082 of them described, and 0 it has stopped sending ([removed](flags/removed.md)). Last change 2026-12-21.

[66 experiments](flags/experiments.md), Figma's A/B tests, 66 of them described.

| Area | Flags |
| --- | --- |
| [Canvas & editing](flags/canvas.md) | 160 |
| [Design systems](flags/ds.md) | 107 |
| [Prototyping & motion](flags/proto.md) | 86 |
| [Dev Mode](flags/dev.md) | 25 |
| [AI](flags/ai.md) | 267 |
| [Figma Make](flags/make.md) | 265 |
| [FigJam](flags/figjam.md) | 48 |
| [Slides](flags/slides.md) | 36 |
| [Sites](flags/sites.md) | 27 |
| [Buzz](flags/buzz.md) | 8 |
| [Files & sharing](flags/files.md) | 73 |
| [Community & plugins](flags/community.md) | 63 |
| [Interface & onboarding](flags/ui.md) | 69 |
| [Plans & admin](flags/billing.md) | 145 |
| [Desktop & mobile](flags/apps.md) | 51 |
| [Performance & internals](flags/internal.md) | 615 |
| [Other](flags/other.md) | 37 |
<!-- /counts -->

Not affiliated with Figma. Descriptions are written from Figma's public client code and can be wrong, as flags can do more than the code that's sent to the browser shows.

## How it works

Every four hours a [GitHub Actions workflow](.github/workflows/sync.yml):

1. Reads the flags in figma.com's sign-in page. Signed out, Figma puts every flag there (`INITIAL_OPTIONS.labmate_data.statsig`). Their values aren't kept, as whether a flag is on depends on the account.
2. Records flags that were added, removed or came back in [`changes.json`](changes.json) and [CHANGELOG.md](CHANGELOG.md).
3. Once a day, in the 20:23 UTC run, for flags with no description, downloads Figma's editor (its JavaScript, its WebAssembly and its English strings) from a file anyone can view, and finds each flag in it. The code around each place a flag is read, with the text of the interface strings it shows, goes to Claude, which writes the title, description and area.
4. In that run, also reads the experiments in the editor's code. Figma sends them only signed in, with their names hashed, so they're found where the code reads them by name, with the parts each one sets and what each is for an account that isn't sent it. New ones, and new parts, go to Claude with that code and the places it's used, which also lists the versions a part picks between.
5. Writes the pages under [`flags/`](flags) and commits.

About half of the flags appear in Figma's client code. The rest are read on Figma's servers or in its other apps, so they're described from their names only. Every description that isn't certain says why: *likely* when Figma's code points to it without fully showing it, and *guessed from its name* when the code shows nothing, when only Figma's canvas engine reads it, or when it isn't in Figma's web app at all.

## Using the data

[`flags.json`](flags.json) is the whole catalog, at a stable address:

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

## Correcting a flag or an experiment

Edit its entry in `flags.json`, set `"source": "human"`, and open a pull request. Entries written by hand are never rewritten. The pages are written again on the next run, or with `node scripts/render.mjs`.

## Running it

Node 22 or later:

```sh
npm ci
node scripts/sync.mjs          # read Figma's flags and record changes
node scripts/experiments.mjs   # read the experiments in Figma's editor and record changes
node scripts/describe.mjs      # describe flags with none (needs ANTHROPIC_API_KEY)
node scripts/describe.mjs --experiments   # the same for experiments
node scripts/render.mjs        # write the pages
```

`describe.mjs` also takes `--names a,b` or `--all` to describe flags again, `--limit` to cap a run (300 by default), and `--export dir` and `--import dir` to describe batches some other way, with the same instructions Claude gets.

The workflow needs an `ANTHROPIC_API_KEY` secret to describe flags. Without one it still tracks them, and keeps an issue listing the flags waiting for a description. Figma's editor is loaded from a public example file; to use another, set a `FIGMA_PUBLIC_FILE` variable to its path, like `/design/<key>/<name>`, for a file shared as "anyone with the link can view". A run of the workflow with `describe` set to flag names, or `all`, describes them again.

## Trying flags

Where the code doesn't say enough, `scripts/probe.mjs` tries flags in Figma's editor. It opens a file once as Figma sends it, then once for each flag with that flag switched, and records what changed: the code that ran, the text on screen, requests, the console and screenshots. Changes that show up for many flags at once are left out as noise. `describe.mjs --probe .cache/probe` adds what it saw to the evidence Claude gets, with the screenshots.

It runs on your own machine, not in the workflow, and needs a Chromium browser (`CHROME_PATH`):

```sh
node scripts/probe.mjs --sample 30                # signed out, viewing a public file
node scripts/probe.mjs --sign-in                  # once: sign in to a throwaway account in a window, open a file it can edit
node scripts/probe.mjs --signed-in --sample 30    # signed in, going through the editor
```

Signed in finds more, as most features need an account that can edit. Use a throwaway account and a file you can lose, as flags Figma hasn't released can break files or reach parts of Figma meant for its staff. The session is kept in `.cache/figma-session.json`, readable only by you. A sample of 30 flags found little either way: switching most of them changes nothing while a file is open.

## License

MIT. Figma is a trademark of Figma, Inc.
