// Ember Coast Grand Prix — the entry program (program/v1, Node 22).
// One job: hand the game in. It copies game/ and screenshots/ from this
// repository into the output directory and writes dossier.json with
// buildDossier from vendor/makefun-game.ts. Nothing else: no network,
// no build step, no randomness — two runs write identical bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail loudly instead of handing in half an entry: the grader would
// refuse a missing game/ or an empty screenshots/ anyway, and a clear
// error here beats a silent bad dossier there.
for (const dir of ['game', 'screenshots']) {
  if (!existsSync(join(repoRoot, dir))) throw new Error(`missing ${dir}/ in ${repoRoot}`);
}
if (readdirSync(join(repoRoot, 'screenshots')).filter((f) => !f.startsWith('.')).length < 3) {
  throw new Error('screenshots/ holds fewer than 3 images');
}

 // /output is a mount in the grader: removing the directory itself fails EBUSY.
// Clear its contents instead; the directory itself must stay.
mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}

cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log(
  `Ember Coast Grand Prix -> ${outDir} (dossier ${dossier.length} bytes, ` +
    `${readdirSync(join(outDir, 'screenshots')).length} screenshots)`,
);
