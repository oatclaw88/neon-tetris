# 🎮 Neon Tetris

A modern, mobile-friendly Tetris game built with vanilla HTML5 Canvas + Web Audio API.
No frameworks, no build step, no external sound files — everything synthesizes in the browser.

**Live demo:** _see GitHub Pages link below_

## ✨ Features

- All 7 tetrominoes (I, O, T, S, Z, J, L) with rotation + wall kicks
- **Ghost piece** preview, **Hold** slot, and a 5-deep **Next** queue (7-bag randomizer)
- **Hard drop / soft drop**, lock delay
- Line-clear scoring (Single/Double/Triple/**Tetris**) with level-based multipliers
- Progressive speed — gravity increases every 10 lines cleared
- **Synthesized sound** via Web Audio API:
  - move, rotate, lock, hard-drop thud, line-clear arpeggios, Tetris fanfare, level-up, game-over
  - optional generative lo-fi background music loop
  - mute toggle
- **Fully responsive** — touch controls on mobile (swipe + buttons), keyboard on desktop
- High score saved to `localStorage`
- Neon gradient aesthetic with glowing blocks

## 🕹️ Controls

### Desktop
| Key | Action |
|-----|--------|
| `←` `→` | Move |
| `↓` | Soft drop |
| `↑` / `X` | Rotate clockwise |
| `Z` | Rotate counterclockwise |
| `Space` | Hard drop |
| `C` / `Shift` | Hold |
| `P` | Pause |

### Mobile
- On-screen buttons: **◀ ▶ ⟳ ▼ DROP HOLD**
- Tap the board to rotate, swipe to move/drop

## 🚀 Run locally

Just open `index.html` in a browser — or serve it:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## 🌐 Deploy

This repo is set up for **GitHub Pages** from the `main` branch root (`/`).
After pushing, enable Pages in repo Settings → Pages, or via the API:

```bash
gh api -X POST repos/:owner/:repo/pages -f source[branch]=main -f source[path]=/
```

## 🛠️ Tech

- Vanilla JS (no dependencies)
- HTML5 Canvas rendering
- Web Audio API for all sound (generated, not sampled)
- CSS Grid + media queries for responsive layout

## License

MIT — do whatever you want.
