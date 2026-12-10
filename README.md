# Nat 1 Chronicles

A D&D 5e-inspired high-fantasy roguelike autobattler built with **TypeScript, Vite, and Three.js**, featuring HD-2D pixel-art diorama visuals, real-time 2D-plane tactical positioning, and a 100% offline **Tabletop Brain** AI driven by weighted decision tables and character flaws.

- **GitHub Repository:** `https://github.com/hembree8991-design/nat-1-chronicles`
- **Live Site (GitHub Pages):** `https://hembree8991-design.github.io/nat-1-chronicles/` *(live, deployed via GitHub Actions)*
- **Project Handoff & Status:** [HANDOFF.md](HANDOFF.md)
- **Design & Spec Docs:** [GDD](docs/GDD.md) · [UI Spec](docs/UI_SPEC.md) · [Roadmap](docs/ROADMAP.md)

## Quick Start

```bash
npm install
npm run dev
```

## Verification & Build

```bash
npm run typecheck
npm test        # runs headless 5e simulation, state machine & M2 economy smoke suite (npm run simtest)
npm run build
```

## GitHub & Deployment Workflow

This repository uses the **GitHub CLI (`gh`)** over HTTPS (`origin` = `https://github.com/hembree8991-design/nat-1-chronicles.git`) and **GitHub Pages (`Source = GitHub Actions`)**.

1. **Authenticate `gh` & configure Git HTTPS:**
   ```powershell
   # On Windows, gh.exe installs to C:\Program Files\GitHub CLI\gh.exe
   gh auth login --hostname github.com --git-protocol https --web --scopes repo,workflow
   gh auth setup-git
   ```
   *(The `workflow` scope is required when pushing changes under `.github/workflows/`.)*
2. **Deploy via push to `main` (or manual dispatch):**
   - Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): `npm ci` -> `npm run typecheck` -> `npm test` -> `npm run build`, then uploads `./dist` and deploys to GitHub Pages.
   - Manual trigger:
     ```bash
     gh workflow run deploy.yml -R hembree8991-design/nat-1-chronicles --ref main
     ```
3. **Monitor deployment runs:**
   ```bash
   gh run list -R hembree8991-design/nat-1-chronicles --limit 5
   gh run watch <run-id> -R hembree8991-design/nat-1-chronicles --exit-status
   ```
