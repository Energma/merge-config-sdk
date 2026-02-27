import type { ConfigAdapter } from './adapter.types';
import type { ConfigPlugin } from './plugin.types';
import type { DeepMergeOptions } from './merge.types';

export interface BuildConfigOptions {
  configDir: string;
  baseDir?: string;       // default: '_base'
  targetsDir?: string;    // default: 'targets'
  envDir?: string;        // default: 'env'
  schemasDir?: string;    // default: 'schemas' (inside baseDir)
  defaultsDir?: string;   // default: 'defaults' (inside baseDir)
  environment: string;
  target?: string;        // build only this target
  output?: string;        // write to file path
  flat?: boolean;         // output unwrapped config when single target (no target key wrapper)
  adapters?: ConfigAdapter[];
  plugins?: ConfigPlugin[];
  mergeOptions?: DeepMergeOptions;
  refOptions?: { strict?: boolean; maxDepth?: number; basePath?: string };
}

export type ConfigOutput = Record<string, Record<string, unknown>>;
