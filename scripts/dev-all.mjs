/**
 * Starts BOTH locale dev servers — Arabic on 4200, English on 4201.
 *
 * Why this exists: translations are compiled in per build (LOCALE_ID is fixed, see core/i18n.ts),
 * so one `ng serve` genuinely cannot render both languages. `npm start` brings up Arabic only, and
 * the language switch then hands the browser to 4201 — which, with nothing having started it, is a
 * blank "can't be reached" page. Every "English is broken" report so far has traced back to this.
 *
 * Ports are duplicated in three other places that must agree: .claude/launch.json,
 * proxy.conf.mjs, and src/app/core/dev-locale-prefix.ts. Change one, change all four.
 */
import { spawn } from 'node:child_process';

const SERVERS = [
  { name: 'ar', args: ['serve', '--port', '4200'] },
  { name: 'en', args: ['serve', '--configuration', 'en', '--port', '4201'] },
];

// shell: true because on Windows `ng` is a .cmd shim, which spawn() cannot exec directly.
const children = SERVERS.map(({ name, args }) => {
  const child = spawn('npx', ['ng', ...args], { stdio: 'inherit', shell: true });
  child.on('exit', (code) => {
    // One server dying leaves the other serving a language whose switch link is dead — the exact
    // half-broken state this script exists to prevent. Take both down instead.
    console.error(`\ndev-all: the ${name} server exited (${code}). Shutting the other one down.`);
    shutdown(code ?? 1);
  });
  return child;
});

let shuttingDown = false;
function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) child.kill();
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('dev-all: Arabic http://localhost:4200  ·  English http://localhost:4201');
