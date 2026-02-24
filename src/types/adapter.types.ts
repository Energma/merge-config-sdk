export interface AdapterContext {
  environment: string;
  tenantName: string;
}

export interface ConfigAdapter {
  name: string;
  priority: number;
  resolve(
    config: Record<string, unknown>,
    context: AdapterContext,
  ): Promise<Record<string, unknown>>;
}
