import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildConfig } from './configBuilder';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_builder__');

beforeAll(() => {
  // _base/
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(
    join(TMP, '_base', 'targetConfiguration.json'),
    JSON.stringify({ targetName: 'base', extraFlags: ['default'] }),
  );
  writeFileSync(
    join(TMP, '_base', 'frontendConfiguration.json'),
    JSON.stringify({ nav: { logo: 'default.png', links: [] } }),
  );
  writeFileSync(
    join(TMP, '_base', 'backendConfiguration.json'),
    JSON.stringify({ featureFlags: { darkMode: false } }),
  );

  // env/
  mkdirSync(join(TMP, 'env'), { recursive: true });
  writeFileSync(join(TMP, 'env', 'dev.json'), JSON.stringify({ s3: 'dev-bucket', apiUrl: 'http://dev.api' }));
  writeFileSync(join(TMP, 'env', 'prod.json'), JSON.stringify({ s3: 'prod-bucket', apiUrl: 'http://prod.api' }));

  // targets/acme/
  mkdirSync(join(TMP, 'targets', 'acme', 'environment'), { recursive: true });
  writeFileSync(
    join(TMP, 'targets', 'acme', 'targetConfiguration.json'),
    JSON.stringify({ targetName: 'Acme' }),
  );
  writeFileSync(
    join(TMP, 'targets', 'acme', 'frontendConfiguration.json'),
    JSON.stringify({ nav: { logo: 'acme.png' } }),
  );
  writeFileSync(
    join(TMP, 'targets', 'acme', 'environment', 'dev.json'),
    JSON.stringify({ debug: true }),
  );
  writeFileSync(
    join(TMP, 'targets', 'acme', 'environment', 'prod.json'),
    JSON.stringify({ debug: false }),
  );

  // targets/beta/
  mkdirSync(join(TMP, 'targets', 'beta'), { recursive: true });
  writeFileSync(
    join(TMP, 'targets', 'beta', 'targetConfiguration.json'),
    JSON.stringify({ targetName: 'Beta' }),
  );
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('buildConfig', () => {
  it('builds config for all targets', async () => {
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
    });

    expect(Object.keys(result).sort()).toEqual(['acme', 'beta']);
  });

  it('merges base + target configs correctly', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });

    // Acme overrides logo, inherits everything else from base
    expect(result.acme.targetConfiguration).toEqual({ targetName: 'Acme', extraFlags: ['default'] });
    expect(result.acme.frontendConfiguration).toEqual({ nav: { logo: 'acme.png', links: [] } });
    expect(result.acme.backendConfiguration).toEqual({ featureFlags: { darkMode: false } });
  });

  it('applies target environment override', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });
    expect(result.acme.environment).toEqual({ dev: { debug: true }, prod: { debug: false } });
  });

  it('applies global environment config', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });
    expect(result.acme._env).toEqual({ s3: 'dev-bucket', apiUrl: 'http://dev.api' });
  });

  it('builds config for a single target', async () => {
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
      target: 'acme',
    });

    expect(Object.keys(result)).toEqual(['acme']);
  });

  it('writes output file when output path given', async () => {
    const outputPath = join(TMP, 'output.json');
    await buildConfig({
      configDir: TMP,
      environment: 'dev',
      output: outputPath,
    });
    expect(existsSync(outputPath)).toBe(true);
  });

  it('runs adapters in priority order', async () => {
    const calls: string[] = [];
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
      target: 'acme',
      adapters: [
        {
          name: 'second',
          priority: 10,
          resolve: async (config, ctx) => {
            calls.push('second');
            return { ...config, secondAdapter: true };
          },
        },
        {
          name: 'first',
          priority: 1,
          resolve: async (config, ctx) => {
            calls.push('first');
            return { ...config, firstAdapter: true };
          },
        },
      ],
    });

    expect(calls).toEqual(['first', 'second']);
    expect(result.acme.firstAdapter).toBe(true);
    expect(result.acme.secondAdapter).toBe(true);
  });

  it('runs plugins after adapters', async () => {
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
      target: 'acme',
      plugins: [
        {
          name: 'removeBackend',
          transform: (config) => {
            const { backendConfiguration, ...rest } = config;
            return rest;
          },
        },
      ],
    });

    expect(result.acme.backendConfiguration).toBeUndefined();
    expect(result.acme.targetConfiguration).toBeDefined();
  });
});

// ---- Structured layout tests ----
const TMP_STRUCTURED = join(__dirname, '__test_fixtures_structured__');

describe('buildConfig (structured layout)', () => {
  beforeAll(() => {
    // _base/defaults/
    mkdirSync(join(TMP_STRUCTURED, '_base', 'defaults'), { recursive: true });
    writeFileSync(
      join(TMP_STRUCTURED, '_base', 'defaults', 'app.json'),
      JSON.stringify({ appName: 'BaseApp', debug: false }),
    );
    writeFileSync(
      join(TMP_STRUCTURED, '_base', 'defaults', 'backend.json'),
      JSON.stringify({ port: 3000, host: 'localhost' }),
    );

    // _base/schemas/
    mkdirSync(join(TMP_STRUCTURED, '_base', 'schemas'), { recursive: true });
    writeFileSync(
      join(TMP_STRUCTURED, '_base', 'schemas', 'app.json'),
      JSON.stringify({ appName: 'string!', debug: 'boolean' }),
    );

    // env/
    mkdirSync(join(TMP_STRUCTURED, 'env'), { recursive: true });
    writeFileSync(join(TMP_STRUCTURED, 'env', 'dev.json'), JSON.stringify({ region: 'us-east-1' }));

    // targets/alpha/
    mkdirSync(join(TMP_STRUCTURED, 'targets', 'alpha'), { recursive: true });
    writeFileSync(
      join(TMP_STRUCTURED, 'targets', 'alpha', 'app.json'),
      JSON.stringify({ appName: 'AlphaApp' }),
    );
  });

  afterAll(() => {
    rmSync(TMP_STRUCTURED, { recursive: true, force: true });
  });

  it('auto-detects structured layout and loads from defaults/', async () => {
    const result = await buildConfig({
      configDir: TMP_STRUCTURED,
      environment: 'dev',
    });

    expect(Object.keys(result)).toEqual(['alpha']);
    // Should merge base defaults + target override
    expect(result.alpha.app).toEqual({ appName: 'AlphaApp', debug: false });
    expect(result.alpha.backend).toEqual({ port: 3000, host: 'localhost' });
  });

  it('includes global env config', async () => {
    const result = await buildConfig({
      configDir: TMP_STRUCTURED,
      environment: 'dev',
    });
    expect(result.alpha._env).toEqual({ region: 'us-east-1' });
  });
});
