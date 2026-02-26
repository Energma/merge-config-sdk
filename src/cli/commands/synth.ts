import type { CAC } from 'cac';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { loadDirectory, listSubdirectories } from '../../loader/directoryLoader';
import { loadConfigFile } from '../configFile';
import { loadSchema, validateAgainstSchema } from '../../core/schemaValidator';
import { deepMerge } from '../../core/deepMerge';

function inferType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function validateShape(
  base: Record<string, unknown>,
  target: Record<string, unknown>,
  path: string = '',
): string[] {
  const errors: string[] = [];

  for (const [key, targetVal] of Object.entries(target)) {
    const fullPath = path ? `${path}.${key}` : key;
    const baseVal = base[key];

    if (baseVal === undefined) continue;

    const baseType = inferType(baseVal);
    const targetType = inferType(targetVal);

    if (baseType !== targetType && targetVal !== null) {
      errors.push(`${fullPath}: expected ${baseType}, got ${targetType}`);
      continue;
    }

    if (baseType === 'object' && targetType === 'object') {
      const nested = validateShape(
        baseVal as Record<string, unknown>,
        targetVal as Record<string, unknown>,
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
    .option('--config <dir>', 'Config directory')
    .option('--base-dir <dir>', 'Base config directory name')
    .option('--targets-dir <dir>', 'Targets directory name')
    .action(async (options) => {
      const fileConfig = await loadConfigFile();

      const configDir = options.config || fileConfig.configDir || './configs';
      const baseDir = options.baseDir || fileConfig.baseDir || '_base';
      const targetsDir = options.targetsDir || fileConfig.targetsDir || 'targets';
      const defaultsDirName = fileConfig.defaultsDir || 'defaults';
      const schemasDirName = fileConfig.schemasDir || 'schemas';

      const basePath = join(configDir, baseDir);
      const targetsPath = join(configDir, targetsDir);

      // Auto-detect structured vs flat layout
      const structuredDefaultsPath = join(basePath, defaultsDirName);
      const isStructured = existsSync(structuredDefaultsPath);
      const defaultsPath = isStructured ? structuredDefaultsPath : basePath;

      try {
        console.log('Synthesizing config structure...\n');

        if (isStructured) {
          console.log(`  Structured layout detected (${defaultsDirName}/ + ${schemasDirName}/)\n`);
        }

        // Load base config (defaults)
        const baseConfig = await loadDirectory(defaultsPath);
        console.log(`Base defaults loaded from ${defaultsPath}`);
        const baseKeys = Object.keys(baseConfig);
        console.log(`  Sections: ${baseKeys.join(', ')}\n`);

        // Try to load explicit schema (auto-detects structured vs flat)
        const schema = await loadSchema(basePath, schemasDirName);
        if (schema) {
          const schemaKeys = Object.keys(schema);
          console.log(`  Schema loaded - validating types + required fields`);
          console.log(`  Schema sections: ${schemaKeys.join(', ')}\n`);
        }

        // Validate each target
        const targetNames = await listSubdirectories(targetsPath);
        let totalErrors = 0;

        for (const targetName of targetNames.sort()) {
          const targetPath = join(targetsPath, targetName);
          const targetConfig = await loadDirectory(targetPath);

          const errors: string[] = [];

          if (schema) {
            // Schema-based validation: merge base + target, then validate
            const merged = deepMerge(baseConfig, targetConfig);
            const result = validateAgainstSchema(merged as Record<string, unknown>, schema);
            for (const err of result.errors) {
              errors.push(`${err.path}: ${err.message}`);
            }
          } else {
            // Fallback: type-inference validation
            errors.push(...validateShape(baseConfig, targetConfig));
          }

          if (errors.length === 0) {
            console.log(`  ✓ ${targetName} - valid`);
          } else {
            console.log(`  ✗ ${targetName} - ${errors.length} error(s):`);
            for (const err of errors) {
              console.log(`      - ${err}`);
            }
            totalErrors += errors.length;
          }
        }

        console.log(`\nSynth complete: ${targetNames.length} target(s), ${totalErrors} error(s)`);

        if (totalErrors > 0) {
          process.exit(1);
        }
      } catch (e) {
        console.error(`Synth failed: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
