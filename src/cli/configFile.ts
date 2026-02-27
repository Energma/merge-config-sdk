import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';

export interface ConfigFileOptions {
  configDir?: string;
  baseDir?: string;
  targetsDir?: string;
  envDir?: string;
  schemasDir?: string;
  defaultsDir?: string;
  environment?: string;
  output?: string;
  flat?: boolean;
}

const CONFIG_FILE_NAMES = [
  'config-merge-sdk.config.js',
  'config-merge-sdk.config.mjs',
];

export async function loadConfigFile(cwd: string = process.cwd()): Promise<ConfigFileOptions> {
  for (const name of CONFIG_FILE_NAMES) {
    const filePath = resolve(cwd, name);
    if (existsSync(filePath)) {
      try {
        const fileUrl = pathToFileURL(filePath).href;
        const mod = await import(fileUrl);
        const config = mod.default || mod;
        console.log(`Loaded config from ${name}\n`);
        return config as ConfigFileOptions;
      } catch (e) {
        console.error(`Failed to load ${name}: ${(e as Error).message}`);
        return {};
      }
    }
  }
  return {};
}
