import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildConfig, createConfigBuilder, filterPlugin, envAdapter } from './index';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_integration__');

beforeAll(() => {
  // Full realistic config structure
  // _base/
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(
    join(TMP, '_base', 'targetConfiguration.json'),
    JSON.stringify({
      targetName: 'base',
      extraFlags: ['default'],
      availableRoutes: ['/support'],
    }),
  );
  writeFileSync(
    join(TMP, '_base', 'frontendConfiguration.json'),
    JSON.stringify({
      navigation: { logoUrl: 'default.png', loginCTA: false, links: [] },
      footer: { links: [], websiteUrl: 'example.com' },
      pageMetadata: { support: { h1: 'Support', phoneNumber: '000-000-0000' } },
    }),
  );
  writeFileSync(
    join(TMP, '_base', 'backendConfiguration.json'),
    JSON.stringify({
      featureFlags: { darkMode: false, betaFeature: false },
    }),
  );
  writeFileSync(
    join(TMP, '_base', 'ssm.json'),
    JSON.stringify({
      host: 'smtp.default.com',
      port: 587,
    }),
  );

  // env/
  mkdirSync(join(TMP, 'env'), { recursive: true });
  writeFileSync(join(TMP, 'env', 'dev.json'), JSON.stringify({ s3Bucket: 'dev-bucket', apiUrl: 'http://dev.api' }));
  writeFileSync(join(TMP, 'env', 'prod.json'), JSON.stringify({ s3Bucket: 'prod-bucket', apiUrl: 'http://prod.api' }));

  // targets/acme/
  mkdirSync(join(TMP, 'targets', 'acme', 'environment'), { recursive: true });
  mkdirSync(join(TMP, 'targets', 'acme', 'pages'), { recursive: true });
  writeFileSync(
    join(TMP, 'targets', 'acme', 'targetConfiguration.json'),
    JSON.stringify({ targetName: 'Acme Corp', availableRoutes: ['/support', '/about'] }),
  );
  writeFileSync(
    join(TMP, 'targets', 'acme', 'frontendConfiguration.json'),
    JSON.stringify({
      navigation: { logoUrl: 'acme-logo.png', loginCTA: true },
      footer: { websiteUrl: 'acme.example.com' },
      pageMetadata: { support: { phoneNumber: '555-ACME' } },
    }),
  );
  writeFileSync(
    join(TMP, 'targets', 'acme', 'backendConfiguration.json'),
    JSON.stringify({ featureFlags: { betaFeature: true } }),
  );
  writeFileSync(
    join(TMP, 'targets', 'acme', 'environment', 'dev.json'),
    JSON.stringify({ debug: true }),
  );
  writeFileSync(
    join(TMP, 'targets', 'acme', 'pages', 'support.json'),
    JSON.stringify({ h1: 'Acme Support', formEnabled: true }),
  );

  // targets/beta/
  mkdirSync(join(TMP, 'targets', 'beta'), { recursive: true });
  writeFileSync(
    join(TMP, 'targets', 'beta', 'targetConfiguration.json'),
    JSON.stringify({ targetName: 'Beta Inc' }),
  );
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('Integration: full pipeline', () => {
  it('builds complete multi-target config with correct merge order', async () => {
    const config = await buildConfig({
      configDir: TMP,
      environment: 'dev',
    });

    // Both targets present
    expect(Object.keys(config).sort()).toEqual(['acme', 'beta']);

    // Acme: target overrides merged with base
    const acme = config.acme;
    expect(acme.targetConfiguration).toEqual({
      targetName: 'Acme Corp',
      extraFlags: ['default'],
      availableRoutes: ['/support', '/about'],
    });

    // Deep merge: navigation.loginCTA overridden, links inherited
    expect(acme.frontendConfiguration).toEqual({
      navigation: { logoUrl: 'acme-logo.png', loginCTA: true, links: [] },
      footer: { links: [], websiteUrl: 'acme.example.com' },
      pageMetadata: { support: { h1: 'Support', phoneNumber: '555-ACME' } },
    });

    // Feature flags: betaFeature overridden, darkMode inherited
    expect(acme.backendConfiguration).toEqual({
      featureFlags: { darkMode: false, betaFeature: true },
    });

    // Pages loaded as nested key
    expect(acme.pages).toEqual({ support: { h1: 'Acme Support', formEnabled: true } });

    // SSM inherited from base
    expect(acme.ssm).toEqual({ host: 'smtp.default.com', port: 587 });

    // Global env
    expect(acme._env).toEqual({ s3Bucket: 'dev-bucket', apiUrl: 'http://dev.api' });

    // Beta: minimal override, mostly base
    const beta = config.beta;
    expect(beta.targetConfiguration).toEqual({
      targetName: 'Beta Inc',
      extraFlags: ['default'],
      availableRoutes: ['/support'],
    });
  });

  it('works with builder pattern + plugins', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .setTarget('acme')
      .addPlugin(filterPlugin({ include: ['targetConfiguration', 'frontendConfiguration'] }))
      .build();

    const acme = config.acme;
    expect(acme.targetConfiguration).toBeDefined();
    expect(acme.frontendConfiguration).toBeDefined();
    expect(acme.backendConfiguration).toBeUndefined();
    expect(acme.ssm).toBeUndefined();
  });

  it('writes output file', async () => {
    const outputPath = join(TMP, 'output', 'config.json');
    await buildConfig({
      configDir: TMP,
      environment: 'prod',
      output: outputPath,
    });

    const { readFileSync } = await import('node:fs');
    const written = JSON.parse(readFileSync(outputPath, 'utf-8'));
    expect(written.acme._env.s3Bucket).toBe('prod-bucket');
  });
});
