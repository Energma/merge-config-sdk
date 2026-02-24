import type { DeepMergeOptions } from '../types/merge.types';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeTwo(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  options: DeepMergeOptions = {},
): Record<string, unknown> {
  const { arrayStrategy = 'replace' } = options;
  const output: Record<string, unknown> = { ...target };

  for (const key of Object.keys(source)) {
    const sourceVal = source[key];
    const targetVal = output[key];

    // Null in source = delete key
    if (sourceVal === null || sourceVal === undefined) {
      delete output[key];
      continue;
    }

    // Both are plain objects -> recurse
    if (isPlainObject(targetVal) && isPlainObject(sourceVal)) {
      output[key] = mergeTwo(targetVal, sourceVal, options);
      continue;
    }

    // Both are arrays -> apply strategy
    if (Array.isArray(targetVal) && Array.isArray(sourceVal)) {
      switch (arrayStrategy) {
        case 'concat':
          output[key] = [...targetVal, ...sourceVal];
          break;
        case 'union':
          output[key] = [...new Set([...targetVal, ...sourceVal])];
          break;
        case 'replace':
        default:
          output[key] = [...sourceVal];
          break;
      }
      continue;
    }

    // Everything else: source wins
    output[key] = sourceVal;
  }

  return output;
}

export function deepMerge(
  target: Record<string, unknown>,
  ...sources: (Record<string, unknown> | DeepMergeOptions)[]
): Record<string, unknown> {
  // Detect if last argument is options
  let options: DeepMergeOptions = {};
  let mergeSources = sources as Record<string, unknown>[];

  const last = sources[sources.length - 1];
  if (last && ('arrayStrategy' in last)) {
    options = last as DeepMergeOptions;
    mergeSources = sources.slice(0, -1) as Record<string, unknown>[];
  }

  let result = target;
  for (const source of mergeSources) {
    result = mergeTwo(result, source, options);
  }
  return result;
}
