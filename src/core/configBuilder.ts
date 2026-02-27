import { join } from 'node:path';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { existsSync } from 'node:fs';
import { loadDirectory, listSubdirectories } from '../loader/directoryLoader';
import { deepMerge } from './deepMerge';
import { resolveRefs } from './refResolver';
import { resolveFileRefs } from './fileRefResolver';
import type { BuildConfigOptions, ConfigOutput } from '../types/config.types';
import { loadFile } from '../loader/fileLoader';

export async function buildConfig(options: BuildConfigOptions): Promise<ConfigOutput> {
  const {
    configDir,
    baseDir = '_base',
    targetsDir = 'targets',
    envDir = 'env',
    defaultsDir = 'defaults',
    environment,
    target,
    output,
    flat = false,
    adapters = [],
    plugins = [],
    mergeOptions = {},
    refOptions = {},
  } = options;

  // 1. Load base config (auto-detect structured vs flat layout)
  const basePath = join(configDir, baseDir);
  const structuredDefaultsPath = join(basePath, defaultsDir);
  const isStructured = existsSync(structuredDefaultsPath);
  const defaultsPath = isStructured ? structuredDefaultsPath : basePath;
  const baseConfig = await loadDirectory(defaultsPath);

  // 2. Load global environment config
  let envConfig: Record<string, unknown> = {};
  try {
    const envFilePath = join(configDir, envDir, `${environment}.json`);
    envConfig = await loadFile(envFilePath);
  } catch {
    try {
      const envFilePath = join(configDir, envDir, `${environment}.yaml`);
      envConfig = await loadFile(envFilePath);
    } catch {
      // No global env config for this environment - that's ok
    }
  }

  // 3. Discover target directories
  const targetsPath = join(configDir, targetsDir);
  let targetNames = await listSubdirectories(targetsPath);

  if (target) {
    targetNames = targetNames.filter((name) => name === target);
    if (targetNames.length === 0) {
      throw new Error(`Target "${target}" not found in ${targetsPath}`);
    }
  }

  // 4. Sort adapters by priority
  const sortedAdapters = [...adapters].sort((a, b) => a.priority - b.priority);

  // 5. Build each target
  const result: ConfigOutput = {};

  for (const targetName of targetNames) {
    const targetPath = join(targetsPath, targetName);
    const targetConfig = await loadDirectory(targetPath);

    // Merge: base + target
    let merged = deepMerge(baseConfig, targetConfig, mergeOptions);

    // Add global env
    merged._env = envConfig;

    // Resolve variable $refs (e.g., $env.apiUrl)
    merged = resolveRefs(merged, refOptions) as Record<string, unknown>;

    // Resolve file $refs (e.g., { "$ref": "./file.json" })
    merged = await resolveFileRefs(merged, {
      basePath: targetPath,
      ...refOptions,
    }) as Record<string, unknown>;

    // Run adapters
    for (const adapter of sortedAdapters) {
      merged = await adapter.resolve(merged, { environment, targetName });
    }

    // Run plugins
    for (const plugin of plugins) {
      merged = plugin.transform(merged, { environment, targetName });
    }

    result[targetName] = merged;
  }

  // 6. Handle flat output for single target builds
  let finalResult: ConfigOutput | Record<string, unknown> = result;
  
  if (flat && targetNames.length === 1) {
    // Unwrap single target: { "default": {...} } -> {...}
    finalResult = result[targetNames[0]];
  }

  // 7. Write output if requested
  if (output) {
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, JSON.stringify(finalResult, null, 2), 'utf-8');
  }

  return result;
}
