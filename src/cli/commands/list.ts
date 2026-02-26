import type { CAC } from 'cac';
import { join } from 'node:path';
import { listSubdirectories } from '../../loader/directoryLoader';
import { loadConfigFile } from '../configFile';

export function registerListCommand(cli: CAC): void {
  cli
    .command('list', 'List all targets')
    .option('--config <dir>', 'Config directory')
    .option('--targets-dir <dir>', 'Targets subdirectory name')
    .action(async (options: Record<string, string>) => {
      const fileConfig = await loadConfigFile();

      const configDir = options.config || fileConfig.configDir || './configs';
      const targetsDir = options.targetsDir || fileConfig.targetsDir || 'targets';

      try {
        const targetsPath = join(configDir, targetsDir);
        const targets = await listSubdirectories(targetsPath);

        if (targets.length === 0) {
          console.log('No targets found.');
          return;
        }

        console.log(`Found ${targets.length} target(s):`);
        for (const target of targets.sort()) {
          console.log(`  - ${target}`);
        }
      } catch (e) {
        console.error(`Failed to list targets: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
