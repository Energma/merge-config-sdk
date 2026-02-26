import { describe, it, expect } from 'vitest';
import { filterPlugin } from './filterPlugin';

describe('filterPlugin', () => {
  const sampleConfig = {
    targetConfiguration: { targetName: 'Acme' },
    frontendConfiguration: { nav: { logo: 'acme.png' } },
    backendConfiguration: { featureFlags: { darkMode: true } },
    ssm: { host: 'smtp.aws.com', port: 587 },
  };

  it('includes only specified keys', () => {
    const plugin = filterPlugin({ include: ['targetConfiguration', 'frontendConfiguration'] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', targetName: 'acme' });
    expect(Object.keys(result).sort()).toEqual(['frontendConfiguration', 'targetConfiguration']);
    expect(result.targetConfiguration).toEqual({ targetName: 'Acme' });
  });

  it('excludes specified keys', () => {
    const plugin = filterPlugin({ exclude: ['ssm', 'backendConfiguration'] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', targetName: 'acme' });
    expect(Object.keys(result).sort()).toEqual(['frontendConfiguration', 'targetConfiguration']);
  });

  it('returns empty object when all keys excluded', () => {
    const plugin = filterPlugin({ include: [] });
    const result = plugin.transform(sampleConfig, { environment: 'dev', targetName: 'acme' });
    expect(result).toEqual({});
  });
});
