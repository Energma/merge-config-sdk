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
    join(TMP, '_base', 'tenantConfiguration.json'),
    JSON.stringify({
      tenantName: 'base',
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

  // tenants/acme/
  mkdirSync(join(TMP, 'tenants', 'acme', 'environment'), { recursive: true });
  mkdirSync(join(TMP, 'tenants', 'acme', 'pages'), { recursive: true });
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'Acme Corp', availableRoutes: ['/support', '/about'] }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'frontendConfiguration.json'),
    JSON.stringify({
      navigation: { logoUrl: 'acme-logo.png', loginCTA: true },
      footer: { websiteUrl: 'acme.example.com' },
      pageMetadata: { support: { phoneNumber: '555-ACME' } },
    }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'backendConfiguration.json'),
    JSON.stringify({ featureFlags: { betaFeature: true } }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'environment', 'dev.json'),
    JSON.stringify({ debug: true }),
  );
  writeFileSync(
    join(TMP, 'tenants', 'acme', 'pages', 'support.json'),
    JSON.stringify({ h1: 'Acme Support', formEnabled: true }),
  );

  // tenants/beta/
  mkdirSync(join(TMP, 'tenants', 'beta'), { recursive: true });
  writeFileSync(
    join(TMP, 'tenants', 'beta', 'tenantConfiguration.json'),
    JSON.stringify({ tenantName: 'Beta Inc' }),
  );
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('Integration: full pipeline', () => {
  it('builds complete multi-tenant config with correct merge order', async () => {
    const config = await buildConfig({
      configDir: TMP,
      environment: 'dev',
    });

    // Both tenants present
    expect(Object.keys(config).sort()).toEqual(['acme', 'beta']);

    // Acme: tenant overrides merged with base
    const acme = config.acme;
    expect(acme.tenantConfiguration).toEqual({
      tenantName: 'Acme Corp',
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
    expect(beta.tenantConfiguration).toEqual({
      tenantName: 'Beta Inc',
      extraFlags: ['default'],
      availableRoutes: ['/support'],
    });
  });

  it('works with builder pattern + plugins', async () => {
    const config = await createConfigBuilder()
      .setConfigDir(TMP)
      .setEnvironment('dev')
      .setTenant('acme')
      .addPlugin(filterPlugin({ include: ['tenantConfiguration', 'frontendConfiguration'] }))
      .build();

    const acme = config.acme;
    expect(acme.tenantConfiguration).toBeDefined();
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
