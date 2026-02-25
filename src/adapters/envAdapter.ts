import type { ConfigAdapter, AdapterContext } from '../types/adapter.types';

export interface EnvAdapterOptions {
  prefix: string;
  priority?: number;
}

export function envAdapter(options: EnvAdapterOptions): ConfigAdapter {
  const { prefix, priority = 5 } = options;

  return {
    name: 'env',
    priority,
    async resolve(
      config: Record<string, unknown>,
      _context: AdapterContext,
    ): Promise<Record<string, unknown>> {
      const envOverrides: Record<string, unknown> = {};

      for (const [key, value] of Object.entries(process.env)) {
        if (key.startsWith(prefix) && value !== undefined) {
          const strippedKey = key.slice(prefix.length);
          envOverrides[strippedKey] = value;
        }
      }

      return { ...config, ...envOverrides };
    },
  };
}
