import type { ConfigAdapter, AdapterContext } from '../types/adapter.types';

export interface SsmAdapterOptions {
  prefix: string;
  region?: string;
  priority?: number;
}

export function ssmAdapter(options: SsmAdapterOptions): ConfigAdapter {
  const { prefix, region = 'us-east-1', priority = 50 } = options;

  return {
    name: 'ssm',
    priority,
    async resolve(
      config: Record<string, unknown>,
      context: AdapterContext,
    ): Promise<Record<string, unknown>> {
      try {
        const { SSMClient, GetParametersByPathCommand } = await import('@aws-sdk/client-ssm');
        const client = new SSMClient({ region });

        const ssmPath = `${prefix}/${context.environment}/${context.tenantName}`;
        const command = new GetParametersByPathCommand({
          Path: ssmPath,
          Recursive: true,
          WithDecryption: true,
        });

        const response = await client.send(command);
        const ssmOverrides: Record<string, unknown> = {};

        if (response.Parameters) {
          for (const param of response.Parameters) {
            if (param.Name && param.Value) {
              const relativeKey = param.Name.replace(`${ssmPath}/`, '').replace(/\//g, '.');
              ssmOverrides[relativeKey] = param.Value;
            }
          }
        }

        return { ...config, ...ssmOverrides };
      } catch {
        return config;
      }
    },
  };
}
