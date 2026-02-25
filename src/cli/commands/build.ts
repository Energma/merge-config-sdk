import type { CAC } from 'cac';
import { buildConfig } from '../../core/configBuilder';

export function registerBuildCommand(cli: CAC): void {
  cli
    .command('build', 'Build merged config for an environment')
    .option('--env <environment>', 'Target environment (required)')
    .option('--config <dir>', 'Config directory', { default: './configs' })
    .option('--output <path>', 'Output file path', { default: './full-app.config.json' })
    .option('--tenant <name>', 'Build only this tenant')
    .action(async (options) => {
      if (!options.env) {
        console.error('Error: --env is required');
        process.exit(1);
      }

      try {
        const result = await buildConfig({
          configDir: options.config,
          environment: options.env,
          output: options.output,
          tenant: options.tenant,
        });

        const tenantCount = Object.keys(result).length;
        console.log(`Built config for ${tenantCount} tenant(s) -> ${options.output}`);
      } catch (e) {
        console.error(`Build failed: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
