---
trigger: manual
description: Step-by-step manual release checklist for building and publishing a new Windows installer version of Prompt Architect.
---

# Release Checklist

## 1. Bump version everywhere
- Update the version string to `<ver>` in:
  - `src-tauri/tauri.conf.json` (`version`)
  - `src-tauri/Cargo.toml` (`version`)
  - `README.md` (Download section installer filename)
  - `index.html` (footer version)
  - `tests/unit/desktop_test.js` (version assertions and `Prompt-Architect_<ver>_x64-setup.exe`)

## 2. Regenerate third-party licenses (when `Cargo.lock` or `vendor/` changed)
```powershell
cargo about generate --config src-tauri/about.toml --manifest-path src-tauri/Cargo.toml --output-file THIRD-PARTY-LICENSES.txt src-tauri/about.hbs
```
- Update `tests/helpers/desktop_crates.json` if runtime crates changed.
- Re-run `node tools/capture_screenshots.js` when the UI changes, and commit the PNGs.

## 3. Run automated checks
- `node tests/run_all.js`
- `cargo fmt --manifest-path src-tauri/Cargo.toml --check`
- `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `cargo audit --file src-tauri/Cargo.lock --config src-tauri/audit.toml` (install once: `cargo install cargo-audit --locked`)

## 4. Build, rename, and hash the installer
```powershell
cargo tauri build
```
- Rename `src-tauri\target\release\bundle\nsis\Prompt Architect_<ver>_x64-setup.exe` to `Prompt-Architect_<ver>_x64-setup.exe` (GitHub Releases turns spaces into dots).
- Compute SHA-256:
```powershell
Get-FileHash .\Prompt-Architect_<ver>_x64-setup.exe -Algorithm SHA256
```

## 5. Manual smoke test on the installed app
- Install wizard displays the MIT license.
- `%LOCALAPPDATA%\Prompt Architect\` contains `LICENSE` and `THIRD-PARTY-LICENSES.txt` next to `prompt-architect.exe`.
- 9router works out of the box without `node tools/serve.js`.
- **Remember** / **Forget key** work and `cmdkey /list | Select-String promptarchitect` reflects saved/removed entries.
- **Download** (`.md`) and **Copy** work.
- **"Get a key"** opens the default browser.
- Page transitions are smooth (`index` ↔ editors, tabs, Back) and off when Windows "Animation effects" is off.
- Icons render and the API-key eye toggle swaps icons.
- The DevTools console shows zero CSP errors on all 4 pages.
- Installing over the previous version keeps saved keys (Credential Manager) and settings.
- The installer, Start-menu entry, taskbar, and window all show the new double-diamond icon.
- In the desktop app, xAI and Fireworks appear and pass **Test connection** with a real key; in the browser they are absent.

## 6. Tag and release (owner pushes)
- Commit release changes, then tag:
```powershell
git tag -a v<ver> -m "Release v<ver>"
```
- The **owner** runs `git push` and `git push origin v<ver>` manually.

## Release-notes template
```markdown
## Prompt Architect v<ver> (Windows x64)

### Checksum
- `Prompt-Architect_<ver>_x64-setup.exe` SHA-256: `<PASTE_SHA256_HERE>`

### Notes
- **Unsigned installer (SmartScreen):** Verify the SHA-256 checksum above, then click **More info → Run anyway**.
- **WebView2:** Preinstalled on Windows 11 and most Windows 10 PCs; older systems need an internet connection once during install.
```
