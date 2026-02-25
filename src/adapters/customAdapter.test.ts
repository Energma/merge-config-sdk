import { describe, it, expect } from 'vitest';
import { customAdapter } from './customAdapter';

describe('customAdapter', () => {
  it('calls the user-provided resolve function', async () => {
    const adapter = customAdapter({
      name: 'vault',
      priority: 10,
      resolve: async (config, ctx) => {
        return { ...config, secret: `${ctx.tenantName}-key` };
      },
    });

    const result = await adapter.resolve(
      { existing: true },
      { environment: 'dev', tenantName: 'acme' },
    );

    expect(result.existing).toBe(true);
    expect(result.secret).toBe('acme-key');
  });

  it('passes through name and priority', () => {
    const adapter = customAdapter({
      name: 'myAdapter',
      priority: 99,
      resolve: async (config) => config,
    });

    expect(adapter.name).toBe('myAdapter');
    expect(adapter.priority).toBe(99);
  });
});
