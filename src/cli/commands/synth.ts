import type { CAC } from 'cac';
import { join } from 'node:path';
import { loadDirectory, listSubdirectories } from '../../loader/directoryLoader';

function inferType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function validateShape(
  base: Record<string, unknown>,
  tenant: Record<string, unknown>,
  path: string = '',
): string[] {
  const errors: string[] = [];

  for (const [key, tenantVal] of Object.entries(tenant)) {
    const fullPath = path ? `${path}.${key}` : key;
    const baseVal = base[key];

    // Skip keys that don't exist in base (tenant-specific additions are OK)
    if (baseVal === undefined) continue;

    const baseType = inferType(baseVal);
    const tenantType = inferType(tenantVal);

    // Type mismatch
    if (baseType !== tenantType && tenantVal !== null) {
      errors.push(`${fullPath}: expected ${baseType}, got ${tenantType}`);
      continue;
    }

    // Recurse into objects
    if (baseType === 'object' && tenantType === 'object') {
      const nested = validateShape(
        baseVal as Record<string, unknown>,
        tenantVal as Record<string, unknown>,
        fullPath,
      );
      errors.push(...nested);
    }
  }

  return errors;
}

export function registerSynthCommand(cli: CAC): void {
  cli
    .command('synth', 'Validate config structure against base schema')
    .option('--config <dir>', 'Config directory', { default: './configs' })
    .option('--base-dir <dir>', 'Base config directory name', { default: '_base' })
    .option('--tenants-dir <dir>', 'Tenants directory name', { default: 'tenants' })
    .action(async (options) => {
      const configDir = options.config;
      const basePath = join(configDir, options.baseDir);
      const tenantsPath = join(configDir, options.tenantsDir);

      try {
        console.log('Synthesizing config structure...\n');

        // Load base schema
        const baseConfig = await loadDirectory(basePath);
        console.log(`Base schema loaded from ${basePath}`);
        const baseKeys = Object.keys(baseConfig);
        console.log(`  Sections: ${baseKeys.join(', ')}\n`);

        // Validate each tenant
        const tenantNames = await listSubdirectories(tenantsPath);
        let totalErrors = 0;

        for (const tenantName of tenantNames.sort()) {
          const tenantPath = join(tenantsPath, tenantName);
          const tenantConfig = await loadDirectory(tenantPath);

          const errors = validateShape(baseConfig, tenantConfig);

          if (errors.length === 0) {
            console.log(`  ✓ ${tenantName} - valid`);
          } else {
            console.log(`  ✗ ${tenantName} - ${errors.length} error(s):`);
            for (const err of errors) {
              console.log(`      - ${err}`);
            }
            totalErrors += errors.length;
          }
        }

        console.log(`\nSynth complete: ${tenantNames.length} tenant(s), ${totalErrors} error(s)`);

        if (totalErrors > 0) {
          process.exit(1);
        }
      } catch (e) {
        console.error(`Synth failed: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
