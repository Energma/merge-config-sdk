import type { CAC } from 'cac';
import { buildConfig } from '../../core/configBuilder';
import { loadConfigFile } from '../configFile';

export function registerBuildCommand(cli: CAC): void {
  cli
    .command('build', 'Build merged config for an environment')
    .option('--env <environment>', 'Target environment')
    .option('--config <dir>', 'Config directory')
    .option('--output <path>', 'Output file path')
    .option('--tenant <name>', 'Build only this tenant')
    .action(async (options) => {
      const fileConfig = await loadConfigFile();

      const env = options.env || fileConfig.environment || process.env.NODE_ENV;
      const configDir = options.config || fileConfig.configDir || './configs';
      const output = options.output || fileConfig.output || './full-app.config.json';
      const tenant = options.tenant;
      const baseDir = fileConfig.baseDir;
      const tenantsDir = fileConfig.tenantsDir;
      const envDir = fileConfig.envDir;

      if (!env) {
        console.error('Error: --env is required (or set environment in config-merge-sdk.config.js)');
        process.exit(1);
      }

      try {
        const result = await buildConfig({
          configDir,
          environment: env,
          output,
          tenant,
          baseDir,
          tenantsDir,
          envDir,
        });

        const tenantCount = Object.keys(result).length;
        console.log(`Built config for ${tenantCount} tenant(s) -> ${output}`);
      } catch (e) {
        console.error(`Build failed: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
