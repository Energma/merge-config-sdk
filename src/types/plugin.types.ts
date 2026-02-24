export interface PluginContext {
  environment: string;
  tenantName: string;
}

export interface ConfigPlugin {
  name: string;
  transform(
    config: Record<string, unknown>,
    context: PluginContext,
  ): Record<string, unknown>;
}
