import { join } from 'node:path';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { loadDirectory, listSubdirectories } from '../loader/directoryLoader';
import { deepMerge } from './deepMerge';
import { resolveRefs } from './refResolver';
import type { BuildConfigOptions, ConfigOutput } from '../types/config.types';
import { loadFile } from '../loader/fileLoader';

export async function buildConfig(options: BuildConfigOptions): Promise<ConfigOutput> {
  const {
    configDir,
    baseDir = '_base',
    tenantsDir = 'tenants',
    envDir = 'env',
    environment,
    tenant,
    output,
    adapters = [],
    plugins = [],
    mergeOptions = {},
    refOptions = {},
  } = options;

  // 1. Load base config
  const basePath = join(configDir, baseDir);
  const baseConfig = await loadDirectory(basePath);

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

  // 3. Discover tenant directories
  const tenantsPath = join(configDir, tenantsDir);
  let tenantNames = await listSubdirectories(tenantsPath);

  if (tenant) {
    tenantNames = tenantNames.filter((name) => name === tenant);
    if (tenantNames.length === 0) {
      throw new Error(`Tenant "${tenant}" not found in ${tenantsPath}`);
    }
  }

  // 4. Sort adapters by priority
  const sortedAdapters = [...adapters].sort((a, b) => a.priority - b.priority);

  // 5. Build each tenant
  const result: ConfigOutput = {};

  for (const tenantName of tenantNames) {
    const tenantPath = join(tenantsPath, tenantName);
    const tenantConfig = await loadDirectory(tenantPath);

    // Merge: base + tenant
    let merged = deepMerge(baseConfig, tenantConfig, mergeOptions);

    // Add global env
    merged._env = envConfig;

    // Resolve $refs
    merged = resolveRefs(merged, refOptions) as Record<string, unknown>;

    // Run adapters
    for (const adapter of sortedAdapters) {
      merged = await adapter.resolve(merged, { environment, tenantName });
    }

    // Run plugins
    for (const plugin of plugins) {
      merged = plugin.transform(merged, { environment, tenantName });
    }

    result[tenantName] = merged;
  }

  // 6. Write output if requested
  if (output) {
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, JSON.stringify(result, null, 2), 'utf-8');
  }

  return result;
}
