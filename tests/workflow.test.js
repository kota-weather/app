import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('the publish workflow runs only fixed versions of other people\'s actions', () => {
  const uses = readFileSync('.github/workflows/pages.yml', 'utf8').match(/uses: .*/g);
  expect(uses.length).toBeGreaterThan(0);
  for (const line of uses) expect(line).toMatch(/@[0-9a-f]{40} # v\d/);
});
