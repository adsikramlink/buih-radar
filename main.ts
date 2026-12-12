// Buih Radar entrypoint (Node 22, stdlib only): read the sealed snapshot,
// score pre-token protocols with lib/model.ts, write board.json + data.js,
// copy dashboard/ and screenshots/, then write dossier.json last.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = dirname(fileURLToPath(import.meta.url));
const arg = (name: string, fallback: string) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (hit) return hit.slice(name.length + 3);
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && process.argv[at + 1] ? process.argv[at + 1]! : fallback;
};

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`buih radar: no snapshot at ${inputFile}\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue) {
  process.stderr.write(`buih radar: board refused: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

function stage(name: string): string[] {
  const from = join(root, name);
  if (!existsSync(from)) return [];
  const to = join(out, name);
  mkdirSync(to, { recursive: true });
  const done: string[] = [];
  for (const f of readdirSync(from).sort()) {
    if (f.startsWith('.') || !statSync(join(from, f)).isFile()) continue;
    copyFileSync(join(from, f), join(to, f));
    done.push(f);
  }
  return done;
}

stage('dashboard');
const shots = stage('screenshots');
if (shots.length < 3) {
  process.stderr.write(`buih radar: need 3 screenshots, found ${shots.length}\n`);
  process.exit(1);
}

const dossierPath = join(out, 'dossier.json');
writeFileSync(dossierPath, buildDossier(out, {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
}));
const top = board[0]!;
process.stdout.write(
  `buih radar: ${board.length} rows (${radar.early_size} early, ${radar.live_size} live aside), ` +
  `top ${top.name} $${top.implied_value_usd.toLocaleString('en-US')}, dossier ${dossierPath}\n`,
);
