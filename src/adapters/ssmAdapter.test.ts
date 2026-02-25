import { describe, it, expect } from 'vitest';
import { ssmAdapter } from './ssmAdapter';

describe('ssmAdapter', () => {
  it('has correct name and default priority', () => {
    const adapter = ssmAdapter({ prefix: '/app/config' });
    expect(adapter.name).toBe('ssm');
    expect(adapter.priority).toBe(50);
  });

  it('accepts custom priority', () => {
    const adapter = ssmAdapter({ prefix: '/app', priority: 100 });
    expect(adapter.priority).toBe(100);
  });

  it('resolve returns config unchanged when AWS SDK is not available', async () => {
    const adapter = ssmAdapter({ prefix: '/app/config' });
    const config = { existing: true };
    const result = await adapter.resolve(config, { environment: 'dev', tenantName: 'test' });
    expect(result.existing).toBe(true);
  });
});
