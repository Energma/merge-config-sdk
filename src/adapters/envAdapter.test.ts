import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { envAdapter } from './envAdapter';

describe('envAdapter', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('reads env vars with prefix and merges into config', async () => {
    process.env.APP_DB_HOST = 'localhost';
    process.env.APP_DB_PORT = '5432';
    process.env.UNRELATED = 'ignore';

    const adapter = envAdapter({ prefix: 'APP_' });
    const result = await adapter.resolve(
      { existing: true },
      { environment: 'dev', targetName: 'test' },
    );

    expect(result.existing).toBe(true);
    expect(result.DB_HOST).toBe('localhost');
    expect(result.DB_PORT).toBe('5432');
    expect(result.UNRELATED).toBeUndefined();
  });

  it('has correct name and priority', () => {
    const adapter = envAdapter({ prefix: 'APP_' });
    expect(adapter.name).toBe('env');
    expect(adapter.priority).toBe(5);
  });

  it('uses custom priority', () => {
    const adapter = envAdapter({ prefix: 'APP_', priority: 20 });
    expect(adapter.priority).toBe(20);
  });
});
