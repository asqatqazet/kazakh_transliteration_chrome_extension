# Kazakh Script Helper

Chrome and Firefox extension that transliterates Kazakh text between three writing systems:

- **Cyrillic** ↔ **Perso-Arabic** (the original v1 behaviour)
- **Cyrillic** ↔ **Latin (2021 umlaut standard)** — the official 28-letter alphabet adopted by presidential decree, January 2021

Right-click selected Kazakh text on any web page to convert it. The result appears in a Shadow-DOM modal that can't be styled by the host page. A toolbar popup adds whole-page conversion.

## Install

### Firefox

Firefox requires Mozilla signing for permanent installation on standard Release and Beta builds. You can try the Firefox build locally as a temporary add-on:

1. Go to [Releases](https://github.com/asqatqazet/kazakh_transliteration_chrome_extension/releases) and download the latest `kazakh-script-helper-*-firefox.zip`, or [build it from source](#install-for-development).
2. Unzip it anywhere on your computer.
3. In Firefox, open `about:debugging#/runtime/this-firefox`.
4. Click **Load Temporary Add-on** and select `manifest.json` inside the unzipped folder.
5. The Kazakh Script Helper icon appears in the toolbar.

Temporary add-ons are removed when Firefox restarts. For a permanent end-user installation, the same Firefox package must first be signed through [Mozilla Add-ons](https://addons.mozilla.org/developers/).

The current desktop package targets Firefox 140 or newer.

### Chrome

The extension is not on the Chrome Web Store. The easiest way to use it:

1. Go to [Releases](https://github.com/asqatqazet/kazakh_transliteration_chrome_extension/releases) and download the latest `kazakh-script-helper-*-chrome.zip`.
2. Unzip it anywhere on your computer.
3. In Chrome, open `chrome://extensions`.
4. Toggle **Developer mode** on (top-right).
5. Click **Load unpacked** and select the unzipped folder.
6. The Kazakh Script Helper icon appears in the toolbar.

To update later: download the new release zip, unzip over the old folder, then click the **reload** (↻) button on the extension card in `chrome://extensions`.

> No release yet? You can either build from source below or grab `kazakh-script-helper-chrome-mv3` or `kazakh-script-helper-firefox-mv3` from the latest CI run on the [Actions tab](https://github.com/asqatqazet/kazakh_transliteration_chrome_extension/actions). Artifacts are retained for 14 days.

## Use it

**Convert a selection** — highlight Kazakh text on any page, right-click, and pick one of:

- _Convert to Cyrillic script_
- _Convert to Arabic script_
- _Convert to Latin script (2021)_

The converted text appears in a focused dialog. Use **Copy result** to copy it in one click; press **Esc** or click outside to dismiss.

**Convert a whole page** — click the toolbar icon, pick the target script, and click _Convert whole page_. Reopen the popup and choose _Restore original page_ to undo it. `<code>`, `<pre>`, `<textarea>`, editable regions, and other code-like elements are skipped automatically.

**Adjust behaviour** — click the toolbar icon, then _Options_. You can:

- Choose and preview a font for Kazakh Arabic output. It applies to selections and whole-page conversions.
- Toggle whether И, Й, І collapse to one Latin letter (or disambiguate І as `ı`/`I`)
- Toggle whether Х, Һ collapse to `H` (or render Һ as `Ḣ`/`ḣ`)
- Choose how loanword letters (Ё, Ц, Ч, Щ, Ъ, Ь, Э, Ю, Я) are handled
- Add domains or URLs to skip (one per line; normalized automatically and matched with subdomains)

Mark any element you don't want touched with `data-no-translit` and the page walker will leave it alone.

## Status

v2.0 is a from-scratch rewrite of the original v1.0. The Cyrillic↔Arabic converter is byte-identical to v1 (locked in by snapshot tests against the legacy code's output). The Latin direction is new.

## Install for development

The reproducible build uses Node.js 22 and pnpm 10.34.5 (also pinned in `package.json`).

```bash
pnpm install --frozen-lockfile
pnpm dev          # loads an unpacked Chrome extension with HMR
pnpm dev:firefox  # launches Firefox with the extension and HMR
```

`pnpm dev` opens a Chrome window with the extension already loaded. Edit any file in `src/` and the extension reloads automatically.

## Build

```bash
pnpm build       # → .output/chrome-mv3/
pnpm build:firefox  # → .output/firefox-mv3/
pnpm zip            # Chrome release archive
pnpm zip:firefox    # Firefox extension and source archives for AMO
```

For AMO source review, `pnpm install --frozen-lockfile && pnpm build:firefox` reproduces `.output/firefox-mv3/` from the submitted source archive.

## Test, lint, typecheck

```bash
pnpm test           # vitest
pnpm test:watch
pnpm test:coverage  # coverage report for src/lib/
pnpm compile        # tsc --noEmit
pnpm lint           # eslint flat config
pnpm lint:firefox   # Mozilla web-ext validation (after build:firefox)
pnpm format         # prettier --write
```

CI runs the checks, builds both browsers, validates the Firefox manifest with Mozilla's `web-ext`, and uploads both built extensions as workflow artifacts (see `.github/workflows/ci.yml`).

## Cutting a release

Tag-based — push a `v*` tag and `.github/workflows/release.yml` builds and attaches the Chrome archive plus Firefox extension/source archives to a new GitHub Release:

```bash
git tag v2.0.1
git push origin v2.0.1
```

You can also trigger it manually from the Actions tab (workflow_dispatch input `tag`).

## Project layout

```
src/
  entrypoints/
    background.ts          # background process — context menus, message routing
    content.ts             # content script — message handler
    popup/                 # toolbar popup
    options/               # options page
  lib/
    converter/             # pure transliteration (no browser API deps)
      cyrillic-arabic.ts   # ported verbatim from v1.0
      cyrillic-latin-2021.ts
      script-detect.ts
      index.ts             # public convert() API
    page-walker.ts         # DOM walker with skip list for code/pre/textarea
    ui/modal.ts            # closed Shadow DOM modal
    settings.ts            # cross-browser storage.sync wrapper
    messages.ts            # message protocol types
public/
  _locales/                # en_US, zh_CN
  images/
tests/converter/           # vitest specs + JSON fixtures
scripts/                   # one-shot baseline generator
```

## Options

The options page (opened from the popup or browser add-ons manager) exposes:

- **Arabic font** — preview Noto Sans Arabic (default), Scheherazade New, Noto Kufi Arabic, or the browser default. Save to use the chosen font the next time you convert to Arabic script. The bundled fonts work offline.
- **Collapse И/Й/І to a single Latin letter** — default on; matches the official 2021 decree. Off disambiguates І to dotless `ı`/`I`.
- **Collapse Х/Һ to H** — default on. Off renders Һ as `Ḣ`/`ḣ` (H with dot above) for academic disambiguation.
- **Loanword letter policy** — default _transliterate_ (Ё → Io, Ц → Ts, Ч → Ch, Щ → Şç, Ю → Iu, Я → Ia). Alternative _drop_ removes them entirely (purist 28-letter).
- **Excluded domains** — one domain or URL per line; entries are normalized and match the host or any subdomain.

Settings sync across devices via the browser's `storage.sync` API.

## What v2 changed vs v1

- Manifest v2 → v3 with WXT toolchain (TypeScript, Vite, HMR)
- New Latin (2021) script pair, exposed in context menu and popup
- Vitest suite — converter snapshots plus settings, page restore, and result-dialog coverage
- ESLint + Prettier + GitHub Actions CI
- Copyable, keyboard-accessible Shadow-DOM result dialog — no XSS surface, immune to host CSS
- Skip list (`<code>`, `<pre>`, `<textarea>`, `<input>`, `<script>`, `<style>`, `[contenteditable]`, `[data-no-translit]`)
- Proper popup that actually exists (the v1 manifest referenced one but the file was missing)
- Options page with per-domain exclusion list
- Event-driven MV3 background (a service worker in Chrome and background script in Firefox)

## Out of scope (v2.0)

- MutationObserver-driven live conversion (planned for v2.1)
- Keyboard shortcuts

## License

Same as v1 (see prior commit history).

The bundled fonts are licensed under the SIL Open Font License 1.1. The Noto Sans Arabic 2.012 and Noto Kufi Arabic 2.109 Arabic subsets are from [Fontsource](https://fontsource.org/) packages `@fontsource/noto-sans-arabic` and `@fontsource/noto-kufi-arabic` version 5.3.0. Scheherazade New 4.500 is the Regular webfont from the [upstream SIL release](https://software.sil.org/scheherazade/download/). The license notices are in `public/fonts/`.
