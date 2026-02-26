import { buildConfig } from './configBuilder';
import type { BuildConfigOptions, ConfigOutput } from '../types/config.types';
import type { ConfigAdapter } from '../types/adapter.types';
import type { ConfigPlugin } from '../types/plugin.types';
import type { DeepMergeOptions } from '../types/merge.types';

export class ConfigBuilder {
  private options: Partial<BuildConfigOptions> = {};
  private _adapters: ConfigAdapter[] = [];
  private _plugins: ConfigPlugin[] = [];

  setConfigDir(dir: string): this {
    this.options.configDir = dir;
    return this;
  }

  setBase(dir: string): this {
    this.options.baseDir = dir;
    return this;
  }

  setTargetsDir(dir: string): this {
    this.options.targetsDir = dir;
    return this;
  }

  setEnvDir(dir: string): this {
    this.options.envDir = dir;
    return this;
  }

  setSchemasDir(dir: string): this {
    this.options.schemasDir = dir;
    return this;
  }

  setDefaultsDir(dir: string): this {
    this.options.defaultsDir = dir;
    return this;
  }

  setEnvironment(env: string): this {
    this.options.environment = env;
    return this;
  }

  setTarget(target: string): this {
    this.options.target = target;
    return this;
  }

  setOutput(path: string): this {
    this.options.output = path;
    return this;
  }

  setMergeOptions(opts: DeepMergeOptions): this {
    this.options.mergeOptions = opts;
    return this;
  }

  setRefOptions(opts: { strict?: boolean }): this {
    this.options.refOptions = opts;
    return this;
  }

  addAdapter(adapter: ConfigAdapter): this {
    this._adapters.push(adapter);
    return this;
  }

  addPlugin(plugin: ConfigPlugin): this {
    this._plugins.push(plugin);
    return this;
  }

  async build(): Promise<ConfigOutput> {
    if (!this.options.configDir) {
      throw new Error('configDir is required. Call .setConfigDir() first.');
    }
    if (!this.options.environment) {
      throw new Error('environment is required. Call .setEnvironment() first.');
    }

    return buildConfig({
      configDir: this.options.configDir,
      environment: this.options.environment,
      baseDir: this.options.baseDir,
      targetsDir: this.options.targetsDir,
      envDir: this.options.envDir,
      schemasDir: this.options.schemasDir,
      defaultsDir: this.options.defaultsDir,
      target: this.options.target,
      output: this.options.output,
      adapters: this._adapters,
      plugins: this._plugins,
      mergeOptions: this.options.mergeOptions,
      refOptions: this.options.refOptions,
    });
  }
}

export function createConfigBuilder(): ConfigBuilder {
  return new ConfigBuilder();
}
