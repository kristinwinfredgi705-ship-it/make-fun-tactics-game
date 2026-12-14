# Emberfall Tactics — Ashes of the Ninth Banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kristinwinfredgi705-ship-it/make-fun-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kristinwinfredgi705-ship-it/make-fun-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Five heroes, three battlefields, one burned banner to raise again.

Command Ser Brannic (knight), Wisp (rogue), Yara Flint (archer), Odile
Ember (mage) and Sister Maud (cleric) across an isometric 12×9 grid
against the Ashen host — brutes, stalkers, hexers, slingers and the
Ash Warden himself. Every hero moves once and acts once per turn:
blue tiles show real Dijkstra movement over terrain costs, red rings
mark targets in range, and hovering a foe opens an honest forecast
(hit chance, damage, cover, high ground, backstab crits) before you
commit. Forest and ruins give cover, hills extend range and damage,
rivers block and bridges cross. Each hero carries two skills on
cooldowns — shield slams that stun, a piercing shot through a whole
line, ember novas that burn friends too, radiant heals and banner
shields — and the enemy AI hunts your healer, finishes the wounded,
takes cover and spends its own skills to secure kills. Clear the
Ford of Cinders, the Ruins of the Ninth Banner and the Ash Warden's
scorched hill; each battle is graded S–C on turns against par and
heroes standing, wounds carry between battles (two-thirds healed), and the
campaign ends with your full record.

## Play

Open `game/index.html` in a desktop browser — no build step, no
network, no libraries. All art is code-drawn canvas; all sound is
WebAudio synthesis (steel, arrows, fire, a dusk drone).

- **Click hero → blue tile** — move (dotted path preview)
- **Click red-ringed foe** — attack, forecast first (faint red is the full range)
- **Skill buttons / 1 · 2** — aim in purple, click to unleash
- **Tab** next hero · **E** end turn · **Q** wait/guard (+4 shield) · **U** undo move · **M** mute
- **Arrows/WASD + Enter** — full keyboard command

## How it is built

| File | Job |
| --- | --- |
| `game/src/data.js` | Terrain, ten classes, twenty skills, three hand-built maps |
| `game/src/state.js` | Rules: movement, forecast, combat, status, enemy AI |
| `game/src/render.js` | Isometric board, code-drawn units, HUD, panels, title |
| `game/src/input.js` | Mouse + keyboard unified into game actions |
| `game/src/audio.js` | WebAudio-synthesised effects and ambience |
| `game/src/main.js` | Campaign flow, frame loop, screenshot staging |
| `main.ts` | Hands the entry in: copies `game/` + `screenshots/`, writes `dossier.json` |

Screenshots in `screenshots/` are real renders of the game itself,
staged with `?shot=cover|skill|move|victory`.
