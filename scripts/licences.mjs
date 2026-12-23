// Puts the licence texts of everything the build contains into `licences.txt`, next to the app.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// The licence file of a package, or the licence section of its readme when it has no such file.
function licenceOf(dir) {
  const files = readdirSync(dir);
  const file = files.find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  if (file) return readFileSync(join(dir, file), 'utf8');
  const readme = files.find((f) => /^readme/i.test(f));
  const section = readme && readFileSync(join(dir, readme), 'utf8').match(/^#+ *licen[cs]e[\s\S]*/im);
  if (!section) throw new Error(`No licence text found in ${dir}`);
  return section[0];
}

// The bundler puts a few helper lines of its own into the app.
const BUNDLER = 'node_modules/rolldown';

export function licencesText(root) {
  const { packages } = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
  const shipped = Object.entries(packages).filter(([path, p]) => path && (!p.dev || path === BUNDLER) && existsSync(join(root, path)));
  const parts = shipped.map(([path, p]) => `${path.replace(/^.*node_modules\//, '')} ${p.version} (${p.license})\n\n${licenceOf(join(root, path)).trim()}`);
  const line = `\n\n${'='.repeat(78)}\n\n`;
  return ['Licences and credits', readFileSync(join(root, 'DATA-CREDITS.md'), 'utf8').trim(), 'Software and font', ...parts].join(line).replaceAll('\r\n', '\n') + '\n';
}

export function licences() {
  let root;
  return {
    name: 'licences',
    configResolved: (config) => void (root = config.root),
    configureServer: (server) => void server.middlewares.use('/licences.txt', (_, res) => {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(licencesText(root));
    }),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'licences.txt', source: licencesText(root) });
    },
  };
}
