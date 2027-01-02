<div align="center">

# Claude Web 3.0

**A calm, Claude-inspired UI extension for SillyTavern — complete with an interactive Clawd desktop mascot.**

<p>
  <img alt="Version 3.1.3" src="https://img.shields.io/badge/Version-3.1.3-C6613F?style=flat&labelColor=F0EEE6" />
  <img alt="For SillyTavern" src="https://img.shields.io/badge/For-SillyTavern-5E5D59?style=flat&labelColor=F0EEE6" />
  <a href="LICENSE"><img alt="License GPL-3.0-only" src="https://img.shields.io/badge/License-GPL--3.0--only-5E5D59?style=flat&labelColor=F0EEE6" /></a>
</p>

[简体中文](README.md) | English | [Release Notes (Chinese)](NOTICE.md)

</div>

---

## Highlights

**Claude Web 3.0** (`cw3-conversation`) is a standalone frontend UI extension for SillyTavern. It lives separately from Claude Web 2.0 and does **not** replace or overwrite your 2.0 installation.

### Themes & Palette
- **Three Built-in Looks**: The default **Official (官网)** theme uses a neutral light/dark palette (clean white `#fcfcfb` / deep charcoal `#181818`), alongside a pluggable **Christmas theme (“平安夜来信” / Christmas Eve Letter)** with micro-lights, snow flecks, line icons, and a festive welcome cover (auto-enabled Dec 20–26 unless you pick a theme manually), and a **New Year theme** with lanterns, a tear-off calendar, rooftops, and fireworks (auto-enabled Dec 31–Jan 3 unless you have set it manually). The Official theme is used at all other times.
- **Light/Dark Modes & Custom Tints**: Switch between Day, Night, Follow System, or Scheduled dawn/dusk transitions. Customize **9 color slots** (page, composer, bubble, rail, ink, muted, divider, accent, hover) backed by a 3-layer cascade (`user > theme > base`) so themes never override your picks.

### Reading & Chat Experience
- **Quick Reading Panel (`Aa`)**: Adjust font scale, line spacing (`1.2×–2.2×`), long-form story mode, and avatar visibility right from the top bar. Preferences also offer 6 font families plus local custom fonts, `300–700` font weight, and dialogue quote tinting; the **Background** page turns on the SillyTavern background image with a frosted-glass interface, plus controls for the reading veil, blur, dim, and filters.
- **Thoughtful Long-Chat Tools**: Floor jump navigation, message quote bookmarks, light/dark high-contrast code highlighting with one-click copy, frame-batched streaming updates, optional generation timer, spoiler-free character card masking, and character sprite / Visual Novel mode support.

### Streamlined Sidebar & Unified Controls
- **Focused Navigation**: The sidebar keeps only 4 daily destinations (**Presets, API Connection, World Info, Characters**) plus New Chat and Recent Chats (pin, favorite, rename, export, or delete any character's chat directly, full-library search, `Ctrl / Cmd + K` shortcut). Preferences, Extensions, Formatting, Background, Persona Switching, and Rail Editing live neatly inside the bottom-left **Account Menu**, while third-party topbar extension drawers are surfaced dynamically under **More**.
- **Consistent Custom Controls**: Sliding toggles, custom popover dropdowns and `<datalist>` suggestion menus (replacing jarring OS popups), unified sliders, a 7-step typography scale, and shared motion curves honoring `prefers-reduced-motion`.

### Interactive Mascot Clawd
- **Playful Desktop Companion**: Blinks, performs ambient idle animations, and reacts to typing and generation states. Drag Clawd, flick it with inertia, **catch mini-Clawds mid-air**, and release one above another to snap it into a **Clawd Pile**, where unsupported pieces tumble down naturally.
- **Lazy-Loaded & Toggleable**: Includes Christmas, New Year, and Halloween outfits (heavy art loads on demand), with independent toggles for Clawd, piling, idle motion, and decorations.

---

## Installation

### Option 1: SillyTavern Extension Manager (Recommended)

1. Open SillyTavern and go to **Extensions → Install Extension**.
2. Paste the repository URL below, **leave the branch field empty**, and confirm:
   ```text
   https://github.com/claudenoshujin/cw3-conversation
   ```
3. Refresh the page after installation.

### Option 2: Manual Installation

Copy this repository into your current SillyTavern user's `extensions/cw3-conversation/` folder (making sure `manifest.json` sits at the top level), then enable it and refresh. **No host files need to be replaced.** *(If upgrading manually from an older flat-file snapshot, clear the folder first so obsolete root files are not left behind.)*

> [!IMPORTANT]
> **If you already have Claude Web 2.0 installed:**
> - Do **not** overwrite your 2.0 folder with 3.0 files if you want to keep 2.0.
> - When both are enabled simultaneously, **2.0 takes priority**. In **Manage Extensions**, **disable 2.0 → enable 3.0**, save any edits in progress, and refresh.

---

## Quick Usage & Rollback

- **Themes, Light/Dark, Fonts & Colors**: Open the bottom-left **Account Menu → Preferences → Appearance** (or tap the moon button at the bottom of the sidebar for instant Day/Night switching).
- **Clawd**: Go to **Preferences → Clawd** to toggle Clawd, Clawd Pile, idle motion, decorations, and the Halloween outfit. With the Christmas or New Year theme selected, you can also choose the matching outfit.
- **Background**: Adjust it on the **Background** page.
- **Holiday Options**: With the Christmas theme selected, adjust micro-lights, snow, icons, and more under **Preferences → Appearance → 圣诞主题** (Christmas Theme). With the New Year theme selected, toggle lanterns and fireworks under **元旦主题** (New Year Theme).
- **Updates & Release Notes**: Go to **Extensions → Claude Web**, click “更新 Claude Web” (Update Claude Web), and refresh. Release notes for each version appear on the same page (in Chinese).
- **Extension List**: Less-used built-in components are tucked into “已隐藏” (Hidden) by default. Use “⋯ → 在列表显示” (Show in list) to bring one back.
- **Restore Native UI**: Go to **Extensions → Claude Web**, turn off “启用 Claude Web” (Enable Claude Web). The page reloads immediately into stock SillyTavern (chats, presets, and cards are untouched).
- **Switch Back to 2.0**: Disable 3.0, re-enable your 2.0 extension, and refresh.

---

## Compatibility & Verification Scope

| Area | Details |
| --- | --- |
| **Tested Environments** | Isolated desktop SillyTavern `1.18.0` (desktop & emulated mobile viewports); historical R191 regression on TauriTavern `2.5.1` in an Android 14 emulator; st-mate `1.1.39` with its bookshelf and persona studio (desktop & emulated mobile viewports only) |
| **Uncertified Scope** | This does **not** constitute certification on physical Android or iOS devices; touch quirks, native IMEs, third-party extensions, and other host versions may vary |
| **Package Contents** | Pure frontend extension only — excludes host performance patches, third-party extensions, settings, presets, and chats |

---

## Architecture & Local Checks

Zero bundler, pure native ESM organized into 7 unidirectional layers — see [docs/DESIGN.md](docs/DESIGN.md) for the full design rationale, palette, type scale, and motion spec:

```text
boot.js                   Extension entry referenced by manifest.json; preloads files
entry.js / shell.css      UI entry and stylesheet index, loaded by boot.js
styles/                   12 cascade-ordered component stylesheets
src/
├── core/                 Host-free utilities, single prefs store (prefs.js), icons & motion
├── host/                 Sole boundary for SillyTavern internals & TauriTavern patches
├── chat/                 Reading view, message actions, floors, quotes, code blocks, composer & scroll
├── drawers/              Drawer shell, preset pane & src/drawers/pages/ settings views
├── clawd/                Clawd mascot physics, animations, pile & lazy-loaded art styles
├── shell/                Sidebar, account menu, custom select/suggest menus, appearance & wiring
└── themes/               Self-contained pluggable Christmas (noel) and New Year (newyear) themes
```

Zero-dependency local checks (Node.js):

```bash
node tools/check.mjs   # Verify paths, unidirectional dependencies & 7-step font scale
node tools/test.mjs    # Run core module & regression test suite
```

---

## License

Unless otherwise noted, the source code of Claude Web 3.0 is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`).

### Font licenses

This repository bundles Latin font files for **Hanken Grotesk** and **Newsreader**, both licensed under the **SIL Open Font License 1.1**:

- [Hanken Grotesk license & copyright](fonts/hanken-grotesk-OFL.txt)
- [Newsreader license & copyright](fonts/newsreader-OFL.txt)

> [!NOTE]
> These font licenses apply **only** to their respective font files and do **not** indicate that the rest of this project is distributed under the same license.
