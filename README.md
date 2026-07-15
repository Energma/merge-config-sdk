<p align="center">
  <img src="https://raw.githubusercontent.com/Energma/merge-config-sdk/main/logo.png" alt="logo" width="400" />
</p>

<h1 align="center">Config Merge SDK</h1>

<p align="center">
  Framework-agnostic hierarchical config merge SDK with multi-tenant support, $ref resolution, pluggable adapters, and CLI scaffolding.
</p>

<p align="center">
  <img src="https://img.shields.io/github/last-commit/Energma/merge-config-sdk" alt="Last Commit" />
  <img src="https://img.shields.io/github/stars/Energma/merge-config-sdk" alt="GitHub Stars" />
  <img src="https://img.shields.io/github/issues/Energma/merge-config-sdk" alt="GitHub Issues" />
  <img src="https://img.shields.io/github/contributors/Energma/merge-config-sdk" alt="Contributors" />
  <img src="https://img.shields.io/npm/v/@energma/config-merge-sdk" alt="npm Release" />
</p>

## Features

- 🏗️ **Hierarchical Merging** - Base + Target + Environment configs
- 🔗 **$ref Resolution** - Reference other config files or external sources
- 🎯 **Multi-tenant Support** - Manage multiple targets from a single config base
- 🔌 **Pluggable Adapters** - AWS SSM, environment variables, custom sources
- 🎨 **Plugin System** - Transform configs with custom logic
- 📋 **Schema Validation** - Define and validate config structure
- ⚡ **CLI Tools** - Scaffold, build, and validate configs
- 🔄 **Deep Merge** - Smart merging with array strategies

## Installation

```bash
npm install @energma/config-merge-sdk
```

## Quick Start

### 1. Initialize Project

```bash
npx config-merge-sdk init
```

This creates:
```
configs/
  _base/
    defaults/          # Base configuration (shared)
    schemas/           # Type schemas (optional)
  targets/             # Target-specific configs
  env/                 # Environment overrides
    dev.yaml
    prod.yaml
config-merge-sdk.config.js
```

### 2. Create a Target

```bash
npx config-merge-sdk init target my-app
```

Creates: `configs/targets/my-app/`

### 3. Add Configuration

Edit files in `configs/targets/my-app/`:

```json
// configs/targets/my-app/app.json
{
  "appName": "My Application",
  "version": "1.0.0",
  "features": {
    "auth": true,
    "notifications": true
  }
}
```

### 4. Build Config

```bash
npx config-merge-sdk build --env dev --target my-app
```

## Usage

### Programmatic API

```javascript
import { buildConfig } from '@energma/config-merge-sdk';

const result = await buildConfig({
  configDir: './configs',
  baseDir: '_base',
  targetsDir: 'targets',
  envDir: 'env',
  environment: 'dev',
  target: 'my-app',
  output: './output/config.json'
});

console.log(result['my-app']); // Built configuration
```

### Deep Merge

```javascript
import { deepMerge } from '@energma/config-merge-sdk';

const base = { 
  features: { auth: true },
  servers: ['server1']
};

const override = { 
  features: { notifications: true },
  servers: ['server2']
};

const merged = deepMerge(base, override, {
  arrayMergeStrategy: 'concat' // or 'replace'
});
```

### $ref Resolution

Reference other files:

```json
// configs/targets/my-app/app.json
{
  "database": { "$ref": "./database.json" },
  "features": { "$ref": "../shared/features.json" }
}
```

Resolve references:

```javascript
import { resolveRefs } from '@energma/config-merge-sdk';

const resolved = resolveRefs(config, {
  basePath: './configs/targets/my-app'
});
```

### Adapters

#### Environment Variables Adapter

```javascript
import { buildConfig, envAdapter } from '@energma/config-merge-sdk';

const result = await buildConfig({
  configDir: './configs',
  environment: 'dev',
  adapters: [
    envAdapter({
      prefix: 'APP_',
      mapping: {
        'database.host': 'APP_DB_HOST',
        'database.port': 'APP_DB_PORT'
      },
      priority: 100
    })
  ]
});
```

#### AWS SSM Adapter

```javascript
import { ssmAdapter } from '@energma/config-merge-sdk/adapters';

const result = await buildConfig({
  configDir: './configs',
  environment: 'prod',
  adapters: [
    ssmAdapter({
      region: 'us-east-1',
      paths: ['/myapp/prod/'],
      priority: 100
    })
  ]
});
```

#### Custom Adapter

```javascript
const customAdapter = {
  name: 'my-adapter',
  priority: 50,
  async resolve(config, context) {
    // Fetch from API, database, etc.
    const externalConfig = await fetchFromApi();
    return { ...config, ...externalConfig };
  }
};

const result = await buildConfig({
  configDir: './configs',
  adapters: [customAdapter]
});
```

### Plugins

#### Filter Plugin

```javascript
import { buildConfig, filterPlugin } from '@energma/config-merge-sdk/plugins';

const result = await buildConfig({
  configDir: './configs',
  plugins: [
    filterPlugin({
      include: ['features', 'settings'],
      exclude: ['internal']
    })
  ]
});
```

#### Flatten Plugin

```javascript
import { flattenPlugin } from '@energma/config-merge-sdk/plugins';

const result = await buildConfig({
  configDir: './configs',
  plugins: [
    flattenPlugin({
      delimiter: '_',
      maxDepth: 3
    })
  ]
});
```

#### Custom Plugin

```javascript
const customPlugin = {
  name: 'my-plugin',
  transform(config, context) {
    // Transform config after merging
    return {
      ...config,
      timestamp: new Date().toISOString()
    };
  }
};
```

## CLI Commands

### Initialize Project

```bash
config-merge-sdk init
```

Creates the base project structure with example configs.

### Create Target

```bash
config-merge-sdk init target <name>
```

Scaffolds a new target directory.

### Build Config

```bash
# Build specific target for environment
config-merge-sdk build --env dev --target my-app --output ./dist/config.json

# Build all targets
config-merge-sdk build --env prod

# Build with custom config directory
config-merge-sdk build --config ./my-configs --env dev
```

### List Targets

```bash
config-merge-sdk list
```

Shows all available targets in `configs/targets/`.

### Validate Config

```bash
config-merge-sdk synth
```

Validates configuration structure against schemas.

## Configuration File

`config-merge-sdk.config.js`:

```javascript
export default {
  configDir: './configs',
  baseDir: '_base',
  targetsDir: 'targets',
  envDir: 'env',
  defaultsDir: 'defaults',
  environment: 'dev',
  output: './output/config.json',
};
```

## Directory Structure

### Recommended Structure

```
configs/
  _base/
    defaults/                 # Base configuration (shared)
      app.json
      database.json
    schemas/                  # Validation schemas (optional)
      app.yaml
  targets/                    # Target-specific configs
    my-app/
      app.json               # Override base config
      features.json
    my-app-staging/
      app.json
  env/                        # Environment-specific overrides
    dev.yaml
    staging.yaml
    prod.yaml
```

### Merge Order

Configs are merged in this order (later overrides earlier):

1. **Base Defaults** (`_base/defaults/`)
2. **Target Config** (`targets/<target>/`)
3. **Environment Config** (`env/<environment>.yaml`)
4. **Adapters** (e.g., environment variables, AWS SSM)
5. **Plugins** (transformations)

## Schema Validation

Define schemas in `_base/schemas/`:

```yaml
# _base/schemas/app.yaml
app:
  name: string!          # Required string
  version: string!       # Required string
  port: number           # Optional number
  enabled: boolean       # Optional boolean
  features: object       # Optional object
  tags: array            # Optional array
```

Supported types:
- `string`, `string!` (required)
- `number`, `number!`
- `boolean`, `boolean!`
- `array`, `array!`
- `object`, `object!`

## Advanced Usage

### Multi-tenant Application

```
configs/
  _base/
    defaults/
      app.json            # Shared config
  targets/
    tenant-acme/
      branding.json       # ACME branding
      features.json       # ACME-specific features
    tenant-globex/
      branding.json       # Globex branding
      features.json       # Globex-specific features
```

Build for each tenant:

```bash
config-merge-sdk build --target tenant-acme --env prod
config-merge-sdk build --target tenant-globex --env prod
```

### Environment-specific Overrides

```yaml
# env/dev.yaml
database:
  host: localhost
  port: 5432
debug: true

# env/prod.yaml
database:
  host: prod-db.example.com
  port: 5432
debug: false
```

### $ref with Wildcards

```json
{
  "blogs": { "$ref": "./blog/articles/*.json" }
}
```

This loads all JSON files in `blog/articles/` and merges them into an array.

## API Reference

### `buildConfig(options)`

Build configuration from hierarchical sources.

**Options:**
- `configDir` (string) - Base config directory
- `baseDir` (string) - Base config subdirectory (default: `_base`)
- `targetsDir` (string) - Targets subdirectory (default: `targets`)
- `envDir` (string) - Environment subdirectory (default: `env`)
- `defaultsDir` (string) - Defaults subdirectory (default: `defaults`)
- `environment` (string) - Environment name (e.g., `dev`, `prod`)
- `target` (string) - Target name (optional, builds all if omitted)
- `output` (string) - Output file path (optional)
- `adapters` (array) - Adapter instances
- `plugins` (array) - Plugin instances
- `mergeOptions` (object) - Deep merge options
- `refOptions` (object) - $ref resolution options

**Returns:** `Promise<ConfigOutput>` - Object keyed by target name

### `deepMerge(target, source, options)`

Deep merge two objects.

**Options:**
- `arrayMergeStrategy` - `'concat'` | `'replace'` (default: `'replace'`)

### `resolveRefs(config, options)`

Resolve $ref references in config.

**Options:**
- `basePath` (string) - Base path for relative references
- `maxDepth` (number) - Maximum recursion depth (default: 10)

## Examples

### Real-world Example: Energma Marketing Site

```javascript
// Build script using config-merge-sdk
const { buildConfig } = require('@energma/config-merge-sdk');

async function build() {
  const result = await buildConfig({
    configDir: './configs',
    baseDir: '_base',
    targetsDir: 'targets',
    environment: process.env.NODE_ENV || 'dev',
    target: 'default',
    mergeOptions: {
      arrayMergeStrategy: 'replace'
    }
  });

  // Flatten and restructure for app
  const config = result.default;
  
  // Write to output
  fs.writeFileSync(
    './configv2.json',
    JSON.stringify(config, null, 2)
  );
}
```

## Troubleshooting

### Config not found

```bash
Error: Target "my-app" not found
```

**Solution:** Verify target directory exists:
```bash
ls configs/targets/my-app
```

### $ref not resolving

```bash
Error: Cannot resolve reference: ./missing.json
```

**Solution:** Check that referenced file exists and path is correct.

### Adapter priority conflicts

Adapters run in priority order (lower number = higher priority).

```javascript
adapters: [
  { priority: 10, ... },  // Runs first
  { priority: 50, ... },  // Runs second
  { priority: 100, ... }  // Runs last
]
```

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md)

## License

MIT

## Related

- [Deep Merge Documentation](./docs/deep-merge.md)
- [Adapter Guide](./docs/adapters.md)
- [Plugin Development](./docs/plugins.md)
- [CLI Reference](./docs/cli.md)
