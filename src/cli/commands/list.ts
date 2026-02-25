import type { CAC } from 'cac';
import { join } from 'node:path';
import { listSubdirectories } from '../../loader/directoryLoader';
import { loadConfigFile } from '../configFile';

export function registerListCommand(cli: CAC): void {
  cli
    .command('list tenants', 'List all tenant directories')
    .option('--config <dir>', 'Config directory')
    .option('--tenants-dir <dir>', 'Tenants subdirectory name')
    .action(async (options) => {
      const fileConfig = await loadConfigFile();

      const configDir = options.config || fileConfig.configDir || './configs';
      const tenantsDir = options.tenantsDir || fileConfig.tenantsDir || 'tenants';

      try {
        const tenantsPath = join(configDir, tenantsDir);
        const tenants = await listSubdirectories(tenantsPath);

        if (tenants.length === 0) {
          console.log('No tenants found.');
          return;
        }

        console.log(`Found ${tenants.length} tenant(s):`);
        for (const tenant of tenants.sort()) {
          console.log(`  - ${tenant}`);
        }
      } catch (e) {
        console.error(`Failed to list tenants: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
