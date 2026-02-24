import type { ConfigAdapter } from './adapter.types';
import type { ConfigPlugin } from './plugin.types';
import type { DeepMergeOptions } from './merge.types';

export interface BuildConfigOptions {
  configDir: string;
  baseDir?: string;       // default: '_base'
  tenantsDir?: string;    // default: 'tenants'
  envDir?: string;        // default: 'env'
  environment: string;
  tenant?: string;        // build only this tenant
  output?: string;        // write to file path
  adapters?: ConfigAdapter[];
  plugins?: ConfigPlugin[];
  mergeOptions?: DeepMergeOptions;
  refOptions?: { strict?: boolean };
}

export type ConfigOutput = Record<string, Record<string, unknown>>;
