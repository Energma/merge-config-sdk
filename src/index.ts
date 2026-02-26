// Core
export { deepMerge } from './core/deepMerge';
export { resolveRefs } from './core/refResolver';
export { buildConfig } from './core/configBuilder';
export { createConfigBuilder } from './core/createConfigBuilder';
export { parseSchema, validateAgainstSchema, loadSchema, loadSchemaDirectory } from './core/schemaValidator';

// Types
export type { DeepMergeOptions, ArrayMergeStrategy } from './types/merge.types';
export type { BuildConfigOptions, ConfigOutput } from './types/config.types';
export type { ConfigAdapter, AdapterContext } from './types/adapter.types';
export type { ConfigPlugin, PluginContext } from './types/plugin.types';
export type { RefResolverOptions } from './core/refResolver';
export type { SchemaField, SchemaNode, SchemaError, SchemaValidationResult } from './core/schemaValidator';

// Adapters (also available via @homestory/config-merge-sdk/adapters)
export { envAdapter } from './adapters/envAdapter';
export { customAdapter } from './adapters/customAdapter';
export { ssmAdapter } from './adapters/ssmAdapter';

// Plugins (also available via @homestory/config-merge-sdk/plugins)
export { filterPlugin } from './plugins/filterPlugin';
export { flattenPlugin } from './plugins/flattenPlugin';
