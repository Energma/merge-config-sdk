import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildConfig } from './configBuilder';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_builder__');

beforeAll(() => {
  // _base/
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(
    join(TMP, '_base', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'base', extraFlags: ['default'] }),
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

  // tenants/acme/
  mkdirSync(join(TMP, 'tenants', 'acme', 'environment'), { recursive: true });
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'Acme' }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'frontendConfiguration.json'),
    JSON.stringify({ nav: { logo: 'acme.png' } }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'environment', 'dev.json'),
    JSON.stringify({ debug: true }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'environment', 'prod.json'),
    JSON.stringify({ debug: false }),
  );

  // tenants/beta/
  mkdirSync(join(TMP, 'tenants', 'beta'), { recursive: true });
  writeFileSync(
    join(TMP, 'tenants', 'beta', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'Beta' }),
  );
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('buildConfig', () => {
  it('builds config for all tenants', async () => {
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
    });

    expect(Object.keys(result).sort()).toEqual(['acme', 'beta']);
  });

  it('merges base + tenant configs correctly', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });

    // Acme overrides logo, inherits everything else from base
    expect(result.acme.tenantConfiguration).toEqual({ tenantName: 'Acme', extraFlags: ['default'] });
    expect(result.acme.frontendConfiguration).toEqual({ nav: { logo: 'acme.png', links: [] } });
    expect(result.acme.backendConfiguration).toEqual({ featureFlags: { darkMode: false } });
  });

  it('applies tenant environment override', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });
    expect(result.acme.environment).toEqual({ dev: { debug: true }, prod: { debug: false } });
  });

  it('applies global environment config', async () => {
    const result = await buildConfig({ configDir: TMP, environment: 'dev' });
    expect(result.acme._env).toEqual({ s3: 'dev-bucket', apiUrl: 'http://dev.api' });
  });

  it('builds config for a single tenant', async () => {
    const result = await buildConfig({
      configDir: TMP,
      environment: 'dev',
      tenant: 'acme',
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
      tenant: 'acme',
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
      tenant: 'acme',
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
    expect(result.acme.tenantConfiguration).toBeDefined();
  });
});
