import { describe, it, expect } from 'vitest';
import { filterPlugin } from './filterPlugin';

describe('filterPlugin', () => {
  const sampleConfig = {
    tenantConfiguration: { tenantName: 'Acme' },
    frontendConfiguration: { nav: { logo: 'acme.png' } },
    backendConfiguration: { featureFlags: { darkMode: true } },
    ssm: { host: 'smtp.aws.com', port: 587 },
  };

  it('includes only specified keys', () => {
    const plugin = filterPlugin({ include: ['tenantConfiguration', 'frontendConfiguration'] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', tenantName: 'acme' });
    expect(Object.keys(result).sort()).toEqual(['frontendConfiguration', 'tenantConfiguration']);
    expect(result.tenantConfiguration).toEqual({ tenantName: 'Acme' });
  });

  it('excludes specified keys', () => {
    const plugin = filterPlugin({ exclude: ['ssm', 'backendConfiguration'] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', tenantName: 'acme' });
    expect(Object.keys(result).sort()).toEqual(['frontendConfiguration', 'tenantConfiguration']);
  });

  it('returns empty object when all keys excluded', () => {
    const plugin = filterPlugin({ include: [] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', tenantName: 'acme' });
    expect(result).toEqual({});
  });
});
