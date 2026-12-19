// Starts the local API (tsx server/index.ts) and the Vite UI together. Both bind to 127.0.0.1.
// `npm run dev -- --demo` uses the separate synthetic demo database instead of your real data.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const extra = process.argv.slice(2);
const bin = (name) => resolve(root, 'node_modules', '.bin', process.platform === 'win32' ? `${name}.cmd` : name);
const procs = [
  spawn(bin('tsx'), ['server/index.ts', ...extra], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }),
  spawn(bin('vite'), [], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }),
];
const stop = () => { for (const p of procs) p.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const p of procs) p.on('exit', (code) => { if (code) { console.error(`A dev process exited with ${code}`); stop(); } });
