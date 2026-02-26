import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createConfigBuilder } from './createConfigBuilder';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_builder_pattern__');

beforeAll(() => {
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(join(TMP, '_base', 'targetConfiguration.json'), JSON.stringify({ targetName: 'base' }));
  mkdirSync(join(TMP, 'targets', 'acme'), { recursive: true });
  writeFileSync(join(TMP, 'targets', 'acme', 'targetConfiguration.json'), JSON.stringify({ targetName: 'Acme' }));
  mkdirSync(join(TMP, 'env'), { recursive: true });
  writeFileSync(join(TMP, 'env', 'dev.json'), JSON.stringify({ bucket: 'dev' }));
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('createConfigBuilder', () => {
  it('builds config with fluent API', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .build();

    expect(config.acme.targetConfiguration).toEqual({ targetName: 'Acme' });
  });

  it('chains adapters and plugins', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .addAdapter({
        name: 'test',
        priority: 1,
        resolve: async (cfg) => ({ ...cfg, injected: true }),
      })
      .addPlugin({
        name: 'test',
        transform: (cfg) => {
          const { _env, ...rest } = cfg;
          return rest;
        },
      })
      .build();

    expect(config.acme.injected).toBe(true);
    expect(config.acme._env).toBeUndefined();
  });

  it('supports setTarget for single target build', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .setTarget('acme')
      .build();

    expect(Object.keys(config)).toEqual(['acme']);
  });
});
