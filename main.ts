// Emberfall Tactics — entry program for make.fun's "Make the best
// turn-based tactics game" bounty
// (best-turn-based-tactics-game-20261213-1600).
//
// The game is the static site under game/: plain HTML and ES modules,
// no build step and no network — open game/index.html in a desktop
// browser and command the Ninth Banner. This program only hands the
// entry in: it copies game/ and screenshots/ from beside this file
// into the output directory (/output in the grader,
// MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there with the
// vendored make.fun library, the same way the scorer rebuilds it.
//
//   mkdir -p /tmp/tactics-out && MAKEFUN_OUTPUT_DIR=/tmp/tactics-out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(here, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// Caps from the bounty kit: text_max_bytes shapes the dossier itself;
// the rest make a local run refuse whatever the scorer would refuse,
// so mistakes surface here first instead of in the grade.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(
    `Emberfall Tactics handed in: game/, screenshots/ and dossier.json (${dossier.length} bytes) in ${outputDir}`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written — buildDossier refuses this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
