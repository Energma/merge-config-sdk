export interface PluginContext {
  environment: string;
  targetName: string;
}

export interface ConfigPlugin {
  name: string;
  transform(
    config: Record<string, unknown>,
    context: PluginContext,
  ): Record<string, unknown>;
}
