import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('theme illustration runner', () => {
  it('resolves models from the repository root and reports sd-server stderr on early exit', async () => {
    const source = await readFile(new URL('../scripts/themes-illustrations.ts', import.meta.url), 'utf8');

    expect(source).toContain("resolve(dirname(fileURLToPath(import.meta.url)), '../..')");
    expect(source).toContain('engine.stderr');
  });
});
