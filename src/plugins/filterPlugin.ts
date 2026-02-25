import type { ConfigPlugin, PluginContext } from '../types/plugin.types';

export interface FilterPluginOptions {
  include?: string[];
  exclude?: string[];
}

export function filterPlugin(options: FilterPluginOptions): ConfigPlugin {
  return {
    name: 'filter',
    transform(config: Record<string, unknown>, _context: PluginContext): Record<string, unknown> {
      const { include, exclude } = options;

      if (include) {
        const result: Record<string, unknown> = {};
        for (const key of include) {
          if (key in config) {
            result[key] = config[key];
          }
        }
        return result;
      }

      if (exclude) {
        const result: Record<string, unknown> = { ...config };
        for (const key of exclude) {
          delete result[key];
        }
        return result;
      }

      return config;
    },
  };
}
