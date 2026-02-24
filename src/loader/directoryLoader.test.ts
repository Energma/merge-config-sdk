import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { loadDirectory, listSubdirectories } from './directoryLoader';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const TMP = join(__dirname, '__test_fixtures_dirloader__');

beforeAll(() => {
  // _base/
  mkdirSync(join(TMP, '_base'), { recursive: true });
  writeFileSync(join(TMP, '_base', 'tenantConfiguration.json'), JSON.stringify({ tenantName: 'base', flag: true }));
  writeFileSync(join(TMP, '_base', 'frontendConfiguration.json'), JSON.stringify({ nav: { logo: 'default.png' } }));

  // tenants/acme/
  mkdirSync(join(TMP, 'tenants', 'acme', 'environment'), { recursive: true });
  mkdirSync(join(TMP, 'tenants', 'acme', 'pages'), { recursive: true });
  writeFileSync(join(TMP, 'tenants', 'acme', 'tenantConfiguration.json'), JSON.stringify({ tenantName: 'Acme' }));
  writeFileSync(join(TMP, 'tenants', 'acme', 'frontendConfiguration.json'), JSON.stringify({ nav: { logo: 'acme.png' } }));
  writeFileSync(join(TMP, 'tenants', 'acme', 'environment', 'dev.json'), JSON.stringify({ apiUrl: 'http://dev.api' }));
  writeFileSync(join(TMP, 'tenants', 'acme', 'environment', 'prod.json'), JSON.stringify({ apiUrl: 'http://prod.api' }));
  writeFileSync(join(TMP, 'tenants', 'acme', 'pages', 'support.json'), JSON.stringify({ h1: 'Help' }));

  // tenants/beta/
  mkdirSync(join(TMP, 'tenants', 'beta'), { recursive: true });
  writeFileSync(join(TMP, 'tenants', 'beta', 'tenantConfiguration.json'), JSON.stringify({ tenantName: 'Beta' }));

  // env/
  mkdirSync(join(TMP, 'env'), { recursive: true });
  writeFileSync(join(TMP, 'env', 'dev.json'), JSON.stringify({ s3: 'dev-bucket' }));
  writeFileSync(join(TMP, 'env', 'prod.json'), JSON.stringify({ s3: 'prod-bucket' }));
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('loadDirectory', () => {
  it('loads all JSON files from a directory into a keyed object', async () => {
    const result = await loadDirectory(join(TMP, '_base'));
    expect(result).toEqual({
      tenantConfiguration: { tenantName: 'base', flag: true },
      frontendConfiguration: { nav: { logo: 'default.png' } },
    });
  });

  it('loads nested subdirectories as nested keys', async () => {
    const result = await loadDirectory(join(TMP, 'tenants', 'acme'));
    expect(result.tenantConfiguration).toEqual({ tenantName: 'Acme' });
    expect(result.frontendConfiguration).toEqual({ nav: { logo: 'acme.png' } });
    expect(result.pages).toEqual({ support: { h1: 'Help' } });
    expect(result.environment).toEqual({
      dev: { apiUrl: 'http://dev.api' },
      prod: { apiUrl: 'http://prod.api' },
    });
  });

  it('lists tenant directories', async () => {
    const dirs = await listSubdirectories(join(TMP, 'tenants'));
    expect(dirs.sort()).toEqual(['acme', 'beta']);
  });
});
