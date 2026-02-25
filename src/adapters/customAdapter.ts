import type { ConfigAdapter, AdapterContext } from '../types/adapter.types';

export interface CustomAdapterOptions {
  name: string;
  priority: number;
  resolve: (
    config: Record<string, unknown>,
    context: AdapterContext,
  ) => Promise<Record<string, unknown>>;
}

export function customAdapter(options: CustomAdapterOptions): ConfigAdapter {
  return {
    name: options.name,
    priority: options.priority,
    resolve: options.resolve,
  };
}
