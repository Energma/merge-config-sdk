import type { ConfigPlugin, PluginContext } from '../types/plugin.types';

export interface FlattenPluginOptions {
  separator?: string;
  prefix?: string;
}

export function flattenPlugin(options: FlattenPluginOptions = {}): ConfigPlugin {
  const { separator = '.', prefix } = options;

  function flatten(
    obj: Record<string, unknown>,
    parentKey: string = '',
    result: Record<string, unknown> = {},
  ): Record<string, unknown> {
    for (const [key, value] of Object.entries(obj)) {
      const newKey = parentKey ? `${parentKey}${separator}${key}` : key;

      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        flatten(value as Record<string, unknown>, newKey, result);
      } else {
        result[newKey] = value;
      }
    }
    return result;
  }

  return {
    name: 'flatten',
    transform(config: Record<string, unknown>, _context: PluginContext): Record<string, unknown> {
      const flattened = flatten(config, prefix ?? '');
      return flattened;
    },
  };
}
