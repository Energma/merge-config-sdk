import type { CAC } from 'cac';
import { buildConfig } from '../../core/configBuilder';
import { loadConfigFile } from '../configFile';

export function registerBuildCommand(cli: CAC): void {
  cli
    .command('build', 'Build merged config for an environment')
    .option('--env <environment>', 'Target environment')
    .option('--config <dir>', 'Config directory')
    .option('--output <path>', 'Output file path')
    .option('--target <name>', 'Build only this target')
    .action(async (options) => {
      const fileConfig = await loadConfigFile();

      const env = options.env || fileConfig.environment || process.env.NODE_ENV;
      const configDir = options.config || fileConfig.configDir || './configs';
      const output = options.output || fileConfig.output || './full-app.config.json';
      const target = options.target;
      const baseDir = fileConfig.baseDir;
      const targetsDir = fileConfig.targetsDir;
      const envDir = fileConfig.envDir;
      const defaultsDir = fileConfig.defaultsDir;
      const schemasDir = fileConfig.schemasDir;

      if (!env) {
        console.error('Error: --env is required (or set environment in config-merge-sdk.config.js)');
        process.exit(1);
      }

      try {
        const result = await buildConfig({
          configDir,
          environment: env,
          output,
          target,
          baseDir,
          targetsDir,
          envDir,
          defaultsDir,
          schemasDir,
        });

        const targetCount = Object.keys(result).length;
        console.log(`Built config for ${targetCount} target(s) -> ${output}`);
      } catch (e) {
        console.error(`Build failed: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
