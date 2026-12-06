import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const entry of ['index.html', 'css', 'js', 'assets', 'admin', 'suivi', '.nojekyll']) {
  const src = join(root, entry);
  if (!existsSync(src)) continue;
  cpSync(src, join(dist, entry), { recursive: true });
}

console.log('dist/ prêt :', ['index.html', 'css/', 'js/', 'assets/', 'admin/', 'suivi/'].join(', '));
