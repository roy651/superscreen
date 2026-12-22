// Puts the screen online with Firebase, or updates it:  npm run deploy
// The first time, it also creates your access key and offers to bring over what you set up in the demo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { if (err.code === 'ENOENT') return null; throw new Error(`Can't read ${file}: ${err.message}`); } };
const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (q) => (await rl.question(q)).trim();
const stop = (msg) => { console.error(`\n${msg}`); process.exit(1); };
function firebase(...args) {
  rl.pause();
  const { status } = spawnSync('npx', ['-y', 'firebase-tools@16', ...args], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  rl.resume();
  if (status !== 0) stop('That step did not finish. The message above says why. Once it is fixed, run "npm run deploy" again.');
}

if (!fs.existsSync(at('node_modules', 'firebase-functions'))) stop('Run "npm install" first.');

// 1. The access key, in .env (git ignores it). Firebase gets everything in .env as the server's settings.
try { process.loadEnvFile(at('.env')); } catch {}
if (!process.env.FRAME_TOKEN) {
  process.env.FRAME_TOKEN = randomBytes(24).toString('hex');
  const env = fs.existsSync(at('.env')) ? fs.readFileSync(at('.env'), 'utf8').replace(/^[ \t]*FRAME_TOKEN[ \t]*=.*\n?/gm, '') : '';
  fs.writeFileSync(at('.env'), `${env}${env && !env.endsWith('\n') ? '\n' : ''}FRAME_TOKEN=${process.env.FRAME_TOKEN}\n`, { mode: 0o600 });
  fs.chmodSync(at('.env'), 0o600);
  console.log('Created your access key and saved it in .env.');
}
const token = process.env.FRAME_TOKEN;
if (token.length < 24) stop('FRAME_TOKEN in .env is too short to be safe. Delete that line and run this again to get a new one.');

// 2. Which Firebase project (kept in .firebaserc, which git ignores too)
let project = readJson(at('.firebaserc'))?.projects?.default;
if (!project) {
  project = await ask('Your Firebase project ID (Firebase console → Project settings): ');
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) stop('That is not a project ID. It has small letters, digits and dashes, like superscreen-12ab3.');
  fs.writeFileSync(at('.firebaserc'), `${JSON.stringify({ projects: { default: project } }, null, 2)}\n`);
}
const site = process.env.SUPERSCREEN_URL || `https://${project}.web.app`;

// 3. Deploy. Open screens compare version.json every 2 minutes, and reload when it changes.
fs.writeFileSync(at('public', 'version.json'), `${JSON.stringify({ version: Date.now().toString(36) })}\n`);
if (!process.argv.includes('--skip-deploy')) { firebase('login'); firebase('deploy', '--project', project); }

// 4. Bring over the demo's setup, if there's none online yet
async function call(method, body) {
  const res = await fetch(`${site}/api/setup`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}
const home = readJson(at('.local', 'home.json'));
try {
  const { empty } = await call('GET');
  if (empty && Object.keys(home?.settings || {}).length && /^y/i.test(await ask('\nCopy the family, calendars and other settings from this computer? (y/n) '))) {
    const lists = /^y/i.test(await ask('Copy the shopping and to-do lists too? (y/n) '));
    // The demo encrypts with its own key, so encrypt again with the real one.
    const { seal, unseal } = await import('../lib/settings.js');
    const reseal = (sealed) => { process.env.FRAME_TOKEN = 'demo'; const secret = unseal(sealed); process.env.FRAME_TOKEN = token; return secret ? seal(secret) : undefined; };
    const s = home.settings;
    await call('POST', {
      settings: { ...s, album: reseal(s.album), jokeKey: reseal(s.jokeKey), ...(s.google ? { google: { ...s.google, accounts: (s.google.accounts || []).map((a) => ({ ...a, token: reseal(a.token) })) } } : {}) },
      lanes: Object.fromEntries(Object.entries(home.lanes || {}).filter(([uid]) => !uid.startsWith('demo-'))),
      items: lists ? home.items : [],
    });
    console.log('Copied.');
  }
} catch (err) { stop(`The screen was put online, but it did not answer properly (${err.message}). Wait a minute and run "npm run deploy" again.`); }

console.log(`
Your screen is online. Keep this link private: anyone who has it can see your calendar.
  Screen:  ${site}/?k=${token}
  Phones:  ${site}/lists?k=${token}
`);
rl.close();
