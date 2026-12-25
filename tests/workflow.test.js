import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('the workflows run only fixed versions of other people\'s actions', () => {
  const uses = ['pages', 'score'].flatMap((name) => readFileSync(`.github/workflows/${name}.yml`, 'utf8').match(/uses: .*/g));
  expect(uses.length).toBeGreaterThan(0);
  for (const line of uses) expect(line).toMatch(/@[0-9a-f]{40} # v\d/);
});
