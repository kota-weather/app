import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('the workflows run only fixed versions of other people\'s actions', () => {
  const uses = ['pages', 'score'].flatMap((name) => readFileSync(`.github/workflows/${name}.yml`, 'utf8').match(/uses: .*/g));
  expect(uses.length).toBeGreaterThan(0);
  for (const line of uses) expect(line).toMatch(/@[0-9a-f]{40} # v\d/);
});

// The tests load files through Vite, which accepts more than Node does. The daily job has only Node.
it.each(['score', 'learn', 'cities', 'names'])('scripts/%s.mjs and all it imports can be read by Node itself', (name) => {
  const imports = readFileSync(`scripts/${name}.mjs`, 'utf8').match(/^import .* from '\.\.?\/.*';$/gm).map((line) => line.replace(/'\.\.\//, "'./").replace(/'\.\/(?=[\w-]+\.mjs)/, "'./scripts/"));
  execFileSync(process.execPath, ['--input-type=module', '-e', imports.join('\n')]);
});
