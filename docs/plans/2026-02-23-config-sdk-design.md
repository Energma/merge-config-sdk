# Config Merge SDK Design Document

**Date:** 2026-02-23
**Project:** `@homestory/config-merge-sdk`
**Location:** `/home/oblong/Client/config-merge-sdk/`

---

## 1. Problem Statement

HomeStory operates two config systems across its platform:

- **Legacy (`homestory-platform`):** Express/Expresso-based with runtime merge, template interpolation (`{% %}`), AWS SSM overlay, 12 tenants, 90+ routes, 50+ services. Deeply nested, tightly coupled to the Expresso framework.
- **Playground (`next-playground-rc`):** Build-time `deepMerge` with `filterConfigPlugin`, 9 tenants, clean but limited in scope (support page only). Not reusable outside the Next.js workspace.

Neither system is standalone, reusable, or suitable as a foundation for a multi-app monorepo. We need a single, framework-agnostic config library that:

1. Merges hierarchical JSON/YAML configs (base -> tenant -> environment)
2. Resolves simplified `$ref` references between config values
3. Injects secrets from pluggable providers (AWS SSM built-in + custom adapters)
4. Validates configs against extensible schemas (core + per-app)
5. Scaffolds new tenants and app schemas via CLI
6. Ships as a standalone npm package (TS, Vite/Rollup)

---

## 2. Architecture Overview

```
@homestory/config-merge-sdk
├── Core Engine      ── deepMerge + $ref resolution + config builder
├── Loaders          ── JSON + YAML file/directory loading
├── Adapters         ── Pluggable secret providers (SSM, .env, custom callback)
├── Schemas          ── Core schema + app-specific schema registry + validation
├── Plugins          ── Post-merge transforms (filter, flatten, split)
├── CLI              ── Scaffold tenants/apps, build configs, validate
└── Templates        ── Blueprints for new tenants and app schemas
```

---

## 3. Config Directory Convention

The SDK expects this directory structure (customizable via options):

```
configs/
├── _base/                          # Base template (every tenant inherits)
│   ├── tenantConfiguration.yaml    # Core tenant identity
│   ├── frontendConfiguration.yaml  # UI/branding defaults
│   ├── backendConfiguration.yaml   # Feature flags, services defaults
│   └── ssm.yaml                    # Default SMTP/secret config
│
├── env/                            # Global environment configs
│   ├── dev.yaml
│   ├── beta.yaml
│   └── prod.yaml
│
├── tenants/                        # Per-tenant overrides
│   ├── alliantcu/
│   │   ├── tenantConfiguration.yaml
│   │   ├── frontendConfiguration.yaml
│   │   ├── backendConfiguration.yaml
│   │   ├── pages/
│   │   │   └── support.yaml
│   │   └── environment/
│   │       ├── dev.yaml
│   │       └── prod.yaml
│   ├── rbc/
│   ├── sofi/
│   └── ...
│
└── schemas/                        # App-specific schema extensions
    ├── platform.schema.ts
    └── admin.schema.ts
```

**Supported file formats:** `.json`, `.yaml`, `.yml`

---

## 4. Merge Pipeline

### 4.1 Merge Order (lowest to highest priority)

| Priority | Source | Description |
|----------|--------|-------------|
| 1 | `_base/` | Default values every tenant inherits |
| 2 | `tenants/{name}/*.yaml` | Tenant-specific overrides |
| 3 | `tenants/{name}/environment/{env}.yaml` | Tenant + environment override |
| 4 | `env/{env}.yaml` | Global environment config |
| 5 | Adapter values (SSM, env vars) | External secrets/values |

### 4.2 Deep Merge Algorithm

```typescript
deepMerge(target, source, options?)
```

- **Objects:** Recursively merged (source keys override target keys)
- **Arrays:** Strategy configurable per-call:
  - `'replace'` (default) - source array replaces target entirely
  - `'concat'` - source appended to target
  - `'union'` - deduplicated merge
- **Primitives:** Source wins
- **Null/undefined in source:** Explicitly removes key from target
- **Non-mutating:** Returns a new object, originals untouched

### 4.3 Pipeline Steps

```
Load _base configs
       │
       ▼
For each tenant directory:
       │
       ├── Deep merge: base + tenant configs
       │
       ├── Apply tenant env override (tenants/{name}/environment/{env}.yaml)
       │
       ├── Apply global env config (env/{env}.yaml)
       │
       ├── Resolve $ref references
       │
       ├── Run adapters (SSM, .env, custom) in priority order
       │
       ├── Validate against schemas
       │
       └── Run plugins (filter, flatten, split)
       │
       ▼
Output: merged config keyed by tenant name
```

---

## 5. Reference Resolution (`$ref`)

Simplified references allow config values to reference other config values.

### Syntax

```yaml
# Reference another config key path
apiUrl: "$env.searchApiUrl"

# Concatenation with literal text
fullUrl: "$env.searchApiUrl/listings/v2"

# Reference base config
smtpHost: "$base.ssm.host"

# Reference within same tenant
supportPhone: "$frontendConfiguration.pageMetadata.support.phoneNumber"
```

### Rules

- `$ref` syntax: `$<path.to.value>`
- Resolution happens AFTER merge, BEFORE adapter overlay
- Circular references throw a clear error with the cycle path
- Unresolved references throw an error (strict mode) or remain as-is (lenient mode)
- References can be concatenated with literal strings

---

## 6. Adapter System (Secrets & External Values)

### 6.1 Interface

```typescript
interface ConfigAdapter {
  name: string;
  priority: number;              // Higher = applied later = wins
  resolve(
    config: Record<string, any>,
    context: AdapterContext
  ): Promise<Record<string, any>>;
}

interface AdapterContext {
  environment: string;
  tenantName: string;
}
```

### 6.2 Built-in Adapters

**SSM Adapter** (AWS Systems Manager Parameter Store):
```typescript
ssmAdapter({
  prefix: '/frontend-homestory-ssm',
  region: 'us-east-1',
  assumeRole: true,
  roleArn: 'arn:aws:iam::...',
})
```

**Env Adapter** (process.env / .env files):
```typescript
envAdapter({
  prefix: 'HOMESTORY_',        // Only reads env vars with this prefix
  dotenvPath: '.env.local',    // Optional .env file
})
```

### 6.3 Custom Adapter (user callback)

```typescript
customAdapter({
  name: 'vault',
  priority: 10,
  resolve: async (config, ctx) => {
    const secrets = await myVaultClient.getSecrets(ctx.tenantName);
    return deepMerge(config, secrets);
  }
})
```

### 6.4 Adapter Execution Order

Adapters run sequentially, sorted by `priority` (ascending). Each adapter receives the config as modified by all previous adapters. This guarantees deterministic override order.

---

## 7. Schema System

### 7.1 Core Schema

Every config has a mandatory core shape:

```typescript
interface CoreConfig {
  tenantConfiguration: {
    tenantName: string;
    availableRoutes: string[];
    extraFlags?: string[];
  };
  frontendConfiguration: Record<string, any>;  // App-defined
  backendConfiguration: Record<string, any>;   // App-defined
  environment?: Record<string, any>;
  ssm?: {
    host: string;
    port: number;
    smtpAuth?: { user: string; pass: string };
  };
}
```

### 7.2 App-Specific Schema Extensions

Each app in the monorepo can register additional schema sections:

```typescript
// schemas/platform.schema.ts
export const platformSchema = defineSchema({
  name: 'platform',
  extends: 'core',
  shape: {
    frontendConfiguration: {
      navigation: z.object({
        logoUrl: z.string().url(),
        loginCTA: z.boolean(),
        links: z.array(z.object({ name: z.string(), path: z.string() })),
      }),
      footer: z.object({
        links: z.array(z.object({ href: z.string(), label: z.string() })),
        websiteUrl: z.string().optional(),
      }),
    },
    backendConfiguration: {
      featureFlags: z.record(z.boolean()),
    },
  },
});
```

### 7.3 Validation

- Uses Zod for runtime validation
- Core schema always validated
- App schemas validated only when registered
- Errors include full path to invalid value + expected type

---

## 8. Plugin System

### 8.1 Interface

```typescript
interface ConfigPlugin {
  name: string;
  transform(
    config: Record<string, any>,
    context: PluginContext
  ): Record<string, any>;
}
```

### 8.2 Built-in Plugins

**Filter Plugin** - Include/exclude keys (for public vs server split):

```typescript
filterPlugin({
  include: ['frontendConfiguration', 'tenantConfiguration'],
  // OR
  exclude: ['ssm', 'backendConfiguration'],
})
```

**Flatten Plugin** - Flatten nested config for env var injection:

```typescript
flattenPlugin({ separator: '__', prefix: 'CONFIG' })
// { frontendConfiguration: { navigation: { logoUrl: '...' } } }
// becomes: CONFIG__frontendConfiguration__navigation__logoUrl=...
```

---

## 9. CLI

### 9.1 Commands

```bash
# Initialize a new tenant from blueprint
config-merge-sdk init tenant <name> [--dir ./configs/tenants]
# Creates: configs/tenants/<name>/
#   ├── tenantConfiguration.yaml
#   ├── frontendConfiguration.yaml
#   ├── backendConfiguration.yaml
#   └── environment/
#       ├── dev.yaml
#       ├── beta.yaml
#       └── prod.yaml

# Initialize a new app schema extension
config-merge-sdk init app <name> [--dir ./configs/schemas]
# Creates: configs/schemas/<name>.schema.ts

# Build merged config
config-merge-sdk build --env <environment> [--config ./configs] [--output ./full-app.config.json]

# Validate configs against schemas
config-merge-sdk validate [--config ./configs] [--schemas ./configs/schemas]

# List all tenants
config-merge-sdk list tenants [--config ./configs]
```

### 9.2 Blueprint Templates

Tenant blueprint files live in the package at `src/cli/templates/tenant/` and contain sensible defaults with placeholder values marked for replacement. The CLI replaces `{{tenantName}}` placeholders with the actual tenant name during scaffolding.

---

## 10. Programmatic API

### 10.1 Simple Usage

```typescript
import { buildConfig } from '@homestory/config-merge-sdk';

const config = await buildConfig({
  configDir: './configs',
  baseDir: '_base',
  environment: 'dev',
  output: './full-app.config.json',
});

// config = { alliantcu: { ... }, rbc: { ... }, sofi: { ... } }
```

### 10.2 Builder Pattern (Advanced)

```typescript
import { createConfigBuilder, ssmAdapter, envAdapter, filterPlugin } from '@homestory/config-merge-sdk';

const builder = createConfigBuilder()
  .setConfigDir('./configs')
  .setBase('_base')
  .setTenantsDir('tenants')
  .setEnvironment('prod')
  .addAdapter(ssmAdapter({ prefix: '/frontend-homestory-ssm' }))
  .addAdapter(envAdapter({ prefix: 'HOMESTORY_' }))
  .addPlugin(filterPlugin({ include: ['frontendConfiguration'] }))
  .enableValidation()
  .setOutput('./full-app.config.json');

const config = await builder.build();
```

### 10.3 Single Tenant Build

```typescript
const config = await buildConfig({
  configDir: './configs',
  environment: 'dev',
  tenant: 'alliantcu',  // Build only this tenant
});
```

---

## 11. Build & Distribution

### 11.1 Tech Stack

- **Language:** TypeScript (strict mode)
- **Build:** Vite + Rollup (dual ESM + CJS output)
- **Test:** Vitest
- **Validation:** Zod
- **YAML:** yaml (npm package)
- **CLI:** cac (lightweight CLI framework)
- **AWS SDK:** @aws-sdk/client-ssm (v3, tree-shakeable)

### 11.2 Package Outputs

```json
{
  "name": "@homestory/config-merge-sdk",
  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "bin": {
    "config-merge-sdk": "./dist/cli.mjs"
  },
  "exports": {
    ".": {
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs",
      "types": "./dist/index.d.ts"
    },
    "./adapters": {
      "import": "./dist/adapters/index.mjs",
      "require": "./dist/adapters/index.cjs"
    },
    "./plugins": {
      "import": "./dist/plugins/index.mjs",
      "require": "./dist/plugins/index.cjs"
    }
  }
}
```

### 11.3 Peer Dependencies

- `zod` (validation - user provides)
- `@aws-sdk/client-ssm` (optional - only if using SSM adapter)

---

## 12. Migration Path from Existing Systems

### From `next-playground-rc/workspace/config`:

| Current | New SDK Equivalent |
|---------|-------------------|
| `configBuild.ts` → `deepMerge` + file walking | `configBuilder.ts` + `directoryLoader.ts` |
| `configPlugin.ts` → `filterConfigPlugin` | `filterPlugin.ts` (same API, improved) |
| `tenants_config/_base/` | `configs/_base/` (same concept) |
| `tenants_config/{name}/` | `configs/tenants/{name}/` |
| `src/env/{env}.json` | `configs/env/{env}.yaml` |
| `full-app.config.json` output | Same output format, configurable path |

### From `homestory-platform/app/configs`:

| Current | New SDK Equivalent |
|---------|-------------------|
| `{% defaults.searchApiUrl %}` templates | `$defaults.searchApiUrl` references |
| `{% 365 days \| toMs %}` filter pipes | Removed - compute in code |
| AWS SSM runtime overlay | `ssmAdapter()` built-in |
| Expresso framework merge | `deepMerge()` standalone |
| `app/appConfig.json` (457 lines) | Split across `_base/` + tenant overrides |
| `sites/{name}/` | `configs/tenants/{name}/` |
| `defaults.json` | Absorbed into `_base/` |
| `framework.json` | Out of scope (app-specific, not config-sdk) |
| `router.json`, `middlewares.json` | Out of scope (defined in app code, not config) |

---

## 13. What's In Scope vs Out of Scope

### In Scope (Config Merge SDK handles)

- Hierarchical config merge (base -> tenant -> env)
- `$ref` simplified references
- Secret injection via adapters (SSM, .env, custom)
- Schema validation (core + app extensions)
- Post-merge plugins (filter, flatten)
- CLI scaffolding (new tenants, new app schemas)
- JSON + YAML file loading
- Build-time config generation

### Out of Scope (Apps handle themselves)

- Route definitions (express routes, Next.js pages)
- Middleware chains
- Service/gateway configuration
- Runtime request-based tenant detection (middleware concern)
- CSS/theming (separate workspace concern)
- Component variants (app-level pattern)
- Framework-specific config (next.config.ts, vite.config.ts)

---

## 14. Success Criteria

1. Both existing config systems (`homestory-platform` + `next-playground-rc`) can be migrated to use this SDK
2. Adding a new tenant takes < 1 minute via `config-merge-sdk init tenant`
3. Adding a new app to the monorepo with its own config schema takes < 5 minutes
4. Zero framework coupling - works with Next.js, Express, standalone scripts
5. Type-safe config access with full IntelliSense
6. All secrets handled through adapter system, never hardcoded in JSON
