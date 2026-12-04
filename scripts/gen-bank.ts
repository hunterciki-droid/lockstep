// Generate the deterministic puzzle bank (SPEC §2.3).
// Run: npm run gen
// Writes src/server/data/puzzles.bank.json for BANK_START..BANK_END.
// Fails if any date needs the Monday fallback or its par is out of range.
import { mkdirSync, writeFileSync } from 'node:fs';
import { generatePuzzle } from '../src/shared/engine/generator.ts';
import { BANK_END_DATE_KEY, BANK_START_DATE_KEY, dayConfigForDow } from '../src/shared/engine/constants.ts';
import { addDays, daysBetween, dowFor } from '../src/shared/date.ts';
import type { Puzzle } from '../src/shared/engine/rules.ts';

const out: Record<string, Puzzle> = {};
const total = daysBetween(BANK_START_DATE_KEY, BANK_END_DATE_KEY) + 1;
let failures = 0;

for (let i = 0; i < total; i++) {
  const key = addDays(BANK_START_DATE_KEY, i);
  const t0 = Date.now();
  const res = generatePuzzle(key);
  const ms = Date.now() - t0;
  if (!res) {
    console.error(`${key}: FAILED to generate`);
    failures++;
    continue;
  }
  if (res.fallback) {
    console.error(`${key}: USED MONDAY FALLBACK — bank assertion failed`);
    failures++;
    continue;
  }
  const cfg = dayConfigForDow(dowFor(key));
  if (res.puzzle.par < cfg.parMin || res.puzzle.par > cfg.parMax) {
    console.error(`${key}: par ${res.puzzle.par} outside [${cfg.parMin}, ${cfg.parMax}]`);
    failures++;
    continue;
  }
  out[key] = res.puzzle;
  console.log(`${key} #${res.puzzle.puzzleNo} ${cfg.label} par=${res.puzzle.par} attempts=${res.attempts} ${ms}ms`);
}

if (failures > 0) {
  console.error(`BANK FAILED: ${failures} of ${total} dates`);
  process.exit(1);
}

mkdirSync('src/server/data', { recursive: true });
writeFileSync('src/server/data/puzzles.bank.json', JSON.stringify(out));
console.log(`BANK OK: ${total} puzzles`);
