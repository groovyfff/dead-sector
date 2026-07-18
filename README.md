<div align="center">
  <img src="submissions/covers/dead-sector-landscape-1920x1080.png" alt="DEAD SECTOR cover" width="100%" />

  # DEAD SECTOR

  **One weak signal. Six missing parts. Everything outside is listening.**

  [![Phaser](https://img.shields.io/badge/Phaser-3.90-211f2f?style=for-the-badge&logo=javascript)](https://phaser.io/)
  [![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
  [![CrazyGames Ready](https://img.shields.io/badge/CrazyGames-Submission_Ready-6842ff?style=for-the-badge)](submissions/README.md)
</div>

DEAD SECTOR is an atmospheric top-down survival shooter set inside a procedurally
generated infected quarantine zone. Search abandoned buildings, manage scarce
resources, fight six kinds of infected, repair a vehicle, and rebuild the relay
before extraction becomes impossible.

## Gameplay previews

| Landscape | Portrait |
| :---: | :---: |
| [![Watch landscape gameplay](submissions/covers/dead-sector-landscape-1920x1080.png)](submissions/videos/dead-sector-gameplay-landscape-1920x1080.mp4) | [![Watch portrait gameplay](submissions/covers/dead-sector-portrait-800x1200.png)](submissions/videos/dead-sector-gameplay-portrait-1080x1620.mp4) |
| [1920×1080 MP4](submissions/videos/dead-sector-gameplay-landscape-1920x1080.mp4) | [1080×1620 MP4](submissions/videos/dead-sector-gameplay-portrait-1080x1620.mp4) |

## Highlights

- Streaming deterministic world with roads, forests, buildings, rooms, and loot.
- Six infected archetypes with hearing, pursuit, group alerts, and obstacle avoidance.
- Shooting with recoil, fatigue spread, reloading, hit zones, and multiple weapons.
- Grid-based 8×6 backpack with item rotation, stacking, crafting, and equipment.
- Health, hunger, thirst, fatigue, bleeding, infection, weather, and day/night systems.
- Pulse scanner that reveals supplies while broadcasting noise to nearby enemies.
- Recruitable companion, repairable station wagon, relay objective, and extraction.
- Autosave through local storage and an isolated CrazyGames HTML5 SDK v3 adapter.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / Arrow keys | Move |
| `Shift` | Sprint |
| Left mouse button | Aim and fire |
| `R` | Reload |
| `E` | Search, talk, interact, enter vehicle |
| `Q` | Pulse scanner |
| `F` | Flashlight |
| `Tab` | Backpack |
| `Esc` | Pause |

## Run locally

```bash
npm install
npm run dev
```

Then open the URL printed by Vite. To build the current browser distribution:

```bash
npx vite build
npm run preview
```

## CrazyGames submission

Everything needed for the Developer Portal is stored in [`submissions/`](submissions/README.md):

- upload-ready HTML5 ZIP with `index.html` at its root;
- landscape, portrait, and square cover art;
- silent landscape and portrait gameplay previews;
- copy-ready metadata, controls, QA checklist, and SHA-256 manifest.

<div align="center">
  <img src="submissions/covers/dead-sector-square-800x800.png" alt="DEAD SECTOR square cover" width="31%" />
  <img src="submissions/covers/dead-sector-portrait-800x1200.png" alt="DEAD SECTOR portrait cover" width="31%" />
</div>

## Project structure

```text
src/
  game/data/       Items and loot tables
  game/platform/   CrazyGames SDK boundary
  game/scenes/     Boot and gameplay loop
  game/systems/    Inventory, audio, and saving
  game/world/      Procedural world streaming
  ui/              DOM HUD and inventory
public/audio/      Local sound effects
submissions/       Covers, gameplay videos, build, and portal metadata
```

Asset attribution and third-party notices are documented in
[`THIRD_PARTY_ASSETS.md`](THIRD_PARTY_ASSETS.md) and
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
