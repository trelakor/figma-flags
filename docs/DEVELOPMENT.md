# Development

## How it works

Every four hours a [GitHub Actions workflow](../.github/workflows/sync.yml):

1. Reads the flags in figma.com's sign-in page. Signed out, Figma puts every flag there (`INITIAL_OPTIONS.labmate_data.statsig`). Their values aren't kept, as whether a flag is on depends on the account.
2. Records flags that were added, removed or came back in [`changes.json`](../changes.json) and [CHANGELOG.md](../CHANGELOG.md).
3. Once a day, in the 20:23 UTC run, for flags with no description, downloads Figma's editor (its JavaScript, its WebAssembly and its English strings) from a file anyone can view, and finds each flag in it. The code around each place a flag is read, with the text of the interface strings it shows, goes to Claude, which writes the title, description and area.
4. In that run, also reads the experiments in the editor's code. Figma sends them only signed in, with their names hashed, so they're found where the code reads them by name, with the parts each one sets and what each is for an account that isn't sent it. New ones, and new parts, go to Claude with that code and the places it's used, which also lists the versions a part picks between.
5. Writes the pages under [`flags/`](../flags) and commits.

About half of the flags appear in Figma's client code. The rest are read on Figma's servers or in its other apps, so they're described from their names only. Every description that isn't certain says why: *likely* when Figma's code points to it without fully showing it, and *guessed from its name* when the code shows nothing, when only Figma's canvas engine reads it, or when it isn't in Figma's web app at all.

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

## README graphics

The README's cover, buttons and card are drawn in `assets/readme/readme.html`, each in a light and a dark version, in the style of [Ligma](https://github.com/trelakor/ligma)'s. After editing it, render them again with Chrome, or another Chromium browser at `CHROME_PATH`:

```sh
npm run graphics
```

The flags on the card are real entries copied from `flags.json`, and don't change with it.
