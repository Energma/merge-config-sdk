import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { loadFile } from './fileLoader';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_fileloader__');

beforeAll(() => {
  mkdirSync(TMP, { recursive: true });
  writeFileSync(join(TMP, 'config.json'), JSON.stringify({ name: 'test', port: 3000 }));
  writeFileSync(join(TMP, 'config.yaml'), 'name: test-yaml\nport: 4000\n');
  writeFileSync(join(TMP, 'config.yml'), 'name: test-yml\nitems:\n  - one\n  - two\n');
  writeFileSync(join(TMP, 'invalid.json'), '{ broken json');
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('loadFile', () => {
  it('loads a JSON file', async () => {
    const result = await loadFile(join(TMP, 'config.json'));
    expect(result).toEqual({ name: 'test', port: 3000 });
  });

  it('loads a YAML file', async () => {
    const result = await loadFile(join(TMP, 'config.yaml'));
    expect(result).toEqual({ name: 'test-yaml', port: 4000 });
  });

  it('loads a .yml file', async () => {
    const result = await loadFile(join(TMP, 'config.yml'));
    expect(result).toEqual({ name: 'test-yml', items: ['one', 'two'] });
  });

  it('throws on non-existent file', async () => {
    await expect(loadFile(join(TMP, 'nope.json'))).rejects.toThrow();
  });

  it('throws on invalid JSON', async () => {
    await expect(loadFile(join(TMP, 'invalid.json'))).rejects.toThrow();
  });

  it('throws on unsupported extension', async () => {
    writeFileSync(join(TMP, 'config.toml'), 'key = "val"');
    await expect(loadFile(join(TMP, 'config.toml'))).rejects.toThrow('Unsupported');
  });
});
