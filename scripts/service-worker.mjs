// Writes `sw.js` with the list of files the app needs to start.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function serviceWorker() {
  let root;
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved: (config) => void (root = config.root),
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        // Every browser that can install the app reads woff2, so the older font files stay out.
        const built = Object.values(bundle).filter(({ fileName }) => /\.(js|css|woff2)$|^licences\.txt$/.test(fileName));
        const files = built.map(({ fileName }) => `./${fileName}`).sort();
        const still = readdirSync(join(root, 'public')).sort();
        const hash = createHash('sha256').update(files.join());
        // The one built file without a fingerprint in its name.
        hash.update(bundle['licences.txt'].source);
        for (const file of [join(root, 'index.html'), ...still.map((f) => join(root, 'public', f))]) hash.update(readFileSync(file));
        const source = readFileSync(join(root, 'src/sw.js'), 'utf8')
          .replace('self.__FILES__', JSON.stringify(['./', ...still.map((f) => `./${f}`), ...files]))
          .replace('self.__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)));
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}
