<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/cover-dark.png"><img src="assets/readme/cover-light.png" width="840" alt="Figma flags. Every switch, explained. Built into Ligma"></picture>

Every feature flag Figma sends and every experiment its editor runs, with what each one does

<a href="#browse"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/browse-dark.png"><img src="assets/readme/browse-light.png" width="200" height="48" alt="Browse the flags"></picture></a>&nbsp;&nbsp;<a href="https://raw.githubusercontent.com/trelakor/figma-flags/main/flags.json"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/json-dark.png"><img src="assets/readme/json-light.png" width="184" height="48" alt="Get flags.json"></picture></a>

[Experiments](flags/experiments.md) · [Changelog](CHANGELOG.md) · [Data format](docs/DATA.md) · [Ligma](https://github.com/trelakor/ligma)

</div>

## Why this exists

Figma turns its features on and off per account with feature flags, many of them experiments it tries on some people first. It names them for its engineers and publishes nothing about them. This repository lists each one the way Chrome's `chrome://flags` page does: a title, what turning it on does, and the part of Figma it belongs to.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/explained-dark.png"><img src="assets/readme/explained-light.png" width="880" alt="What Figma sends, and what you read here. h2d_paste: Paste HTML as designs, certain. metronome_typographic_keyframe: Keyframe typography in Motion, certain. ui3p_collab_tool_shortcuts_in_fd: Collab tool shortcuts in Figma Design, likely. bake_m2d: Figma Make to design, guessed"></picture>

[Ligma](https://github.com/trelakor/ligma), a lightweight desktop app for Figma, shows these in its Figma Flags settings, where you can switch them yourself.

## Browse

<!-- counts -->
**2,082 flags**, all described, and **[66 experiments](flags/experiments.md)**, all described. Last change 2026-12-21.

| Area | Flags | Area | Flags |
| :-- | --: | :-- | --: |
| [Canvas & editing](flags/canvas.md) | 160 | [Buzz](flags/buzz.md) | 8 |
| [Design systems](flags/ds.md) | 107 | [Files & sharing](flags/files.md) | 73 |
| [Prototyping & motion](flags/proto.md) | 86 | [Community & plugins](flags/community.md) | 63 |
| [Dev Mode](flags/dev.md) | 25 | [Interface & onboarding](flags/ui.md) | 69 |
| [AI](flags/ai.md) | 267 | [Plans & admin](flags/billing.md) | 145 |
| [Figma Make](flags/make.md) | 265 | [Desktop & mobile](flags/apps.md) | 51 |
| [FigJam](flags/figjam.md) | 48 | [Performance & internals](flags/internal.md) | 615 |
| [Slides](flags/slides.md) | 36 | [Other](flags/other.md) | 37 |
| [Sites](flags/sites.md) | 27 | [Removed](flags/removed.md) | 0 |
<!-- /counts -->

Figma's experiments (A/B tests) are apart from its flags, and can turn a feature on whatever its flag says. They have [their own list](flags/experiments.md), named for what each one tries.

## How it stays up to date

- **Every four hours,** a [GitHub Actions workflow](.github/workflows/sync.yml) reads the flags in figma.com's sign-in page and records what was added, removed or came back in the [changelog](CHANGELOG.md)
- **Once a day,** it finds each new flag in the code of Figma's editor, and Claude writes its title, description and area from that code. New experiments are read and described then too
- **Your account isn't involved.** Signed out, Figma lists every flag. Whether each is on isn't kept, as that depends on the account

About half of the flags appear in Figma's client code. The rest are read on Figma's servers or in its other apps, so they're described from their names only. Every description that isn't certain says why:

| | What it's based on |
| --- | --- |
| **Certain** | Figma's code shows what it does |
| **Likely** | Figma's code points to it without fully showing it |
| **Guessed from its name** | The code shows nothing, only Figma's canvas engine reads it, or it isn't in Figma's web app at all |

See [Development](docs/DEVELOPMENT.md) for each step in full.

## Use the data

[`flags.json`](flags.json) is the whole catalog, at a stable address:

```
https://raw.githubusercontent.com/trelakor/figma-flags/main/flags.json
```

```jsonc
"h2d_paste": {
  "title": "Paste HTML as designs",
  "description": "Lets HTML copied from the browser or the Figma Chrome extension be pasted onto the canvas as editable frames",
  "area": "canvas",
  "confidence": "high",   // high, medium or low: certain, likely or guessed
  "basis": "code",
  "source": "ai",
  "added": "2026-12-21"
}
```

See [Data format](docs/DATA.md) for every field, and for experiments and their parts.

## Correct a description

Edit its entry in `flags.json`, set `"source": "human"`, and open a pull request. Entries written by hand are never rewritten. The pages are written again on the next run, or with `node scripts/render.mjs`.

To run the scripts yourself, or try flags in Figma's editor to see what they change, see [Development](docs/DEVELOPMENT.md).

## Legal

[MIT licensed](LICENSE). Not affiliated with Figma. Figma is a trademark of Figma, Inc. Descriptions are written from Figma's public client code and can be wrong, as flags can do more than the code that's sent to the browser shows.
