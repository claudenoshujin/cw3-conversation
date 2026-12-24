<div align="center">

# Claude Web 3.0

**A UI Extension for SillyTavern (Standalone 3.0 Preview)**

`R191` · `3.0.0-preview.191` · Extension Only · Disable Anytime to Restore Native UI

[简体中文](README.md) | English

</div>

---

## Overview

**Claude Web 3.0** is a standalone 3.0 preview UI extension for SillyTavern. It is separate from the Claude Web 2.0 repository and does **not** replace 2.0.

### Included Features

- **Reading View**: Dedicated reading view for conversations
- **Sidebar**: Integrated sidebar layout
- **Settings Drawer**: Managed under **Extensions → Claude Web**
- **Clawd Desktop Decoration**: Built-in Clawd desktop ornament
- **Built-in Themes**: The Claude theme uses the claude.com palette; the Christmas theme (“平安夜来信” / Christmas Eve Letter) adds micro-lights and snow. Both support day and night

---

## Installation

### Option 1: Install via SillyTavern Extension Manager (Recommended)

1. Open SillyTavern and go to **Extensions → Install Extension**.
2. Enter the repository URL below, **leave the branch field empty**, and confirm:
   ```text
   https://github.com/claudenoshujin/cw3-conversation
   ```
3. Refresh the page after installation.

### Option 2: Manual Installation

Place the contents of this repository into your current SillyTavern user's `extensions/cw3-conversation/` directory (making sure `manifest.json` sits at the top level of that directory), then enable the extension and refresh. **No host files need to be replaced.**

> [!IMPORTANT]
> **If you already have Claude Web 2.0 installed:**
> - If you want to keep 2.0, do **not** overwrite the 2.0 folder with 3.0 files.
> - When both are enabled simultaneously, **2.0 takes priority**. Open **Manage Extensions**, **disable 2.0 → enable 3.0**, save any content you are currently editing, and refresh.

---

## Configuration & Rollback

Adjust extension options under **Extensions → Claude Web**:

- **Switching themes**: Open **偏好设置 (Preferences) → 外观 (Appearance)** and pick **官网 (Claude)**, **纯白 (Plain white)** or **圣诞 (Christmas)** under **主题 (Theme)**. If you have never picked one, Christmas shows from December 20 to 26 and Claude the rest of the year.
- **Micro-lights**: Under **圣诞主题 (Christmas Theme)**, choose between **红银常亮 (Red & Silver Steady)** or **关闭 (Off)**.

### Disabling & Reverting

- **Return to native SillyTavern UI**: Disable 3.0 in **Manage Extensions** and refresh.
- **Switch back to 2.0**: Disable 3.0, re-enable your original 2.0 extension, and refresh.

---

## Release Notes & Compatibility Scope

### R191 Preview Changes

- Includes scroll-position protection after the mobile keyboard closes and adjustments to frontend content staging.
- **Note**: Do not interpret these adjustments as eliminating all long frames.

### Regression Coverage & Boundaries

| Area | Details |
| --- | --- |
| **Regression Coverage** | Desktop SillyTavern `1.18.0`; TauriTavern `2.5.1` on an Android 14 emulator |
| **Uncertified Scope** | This does **not** constitute certification on physical Android or iOS devices; behavior may vary across hosts, extension combinations, and personal settings |
| **Package Contents** | Extension only — excludes host performance patches, third-party extensions, personal settings, presets, and chats |

---

## License

Unless otherwise noted, the source code of Claude Web 3.0 is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`).

### Font licenses

This repository bundles Latin font files for **Hanken Grotesk** and **Newsreader**, both licensed under the **SIL Open Font License 1.1**:

- [Hanken Grotesk license & copyright](fonts/hanken-grotesk-OFL.txt)
- [Newsreader license & copyright](fonts/newsreader-OFL.txt)

> [!NOTE]
> These font licenses apply **only** to their respective font files and do **not** indicate that the rest of this project is distributed under the same license.
