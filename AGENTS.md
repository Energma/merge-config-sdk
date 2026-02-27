# AGENTS.md - AI Agent Guide for config-merge-sdk

**Project**: Config Merge SDK  
**Purpose**: Hierarchical configuration management with multi-tenant support  
**Type**: Node.js Library + CLI Tool

## Quick Reference

### Commands

```bash
# Initialize new project
config-merge-sdk init

# Create new target
config-merge-sdk init target <name>

# Build config
config-merge-sdk build --env dev --target <name>

# List targets
config-merge-sdk list

# Validate config
config-merge-sdk synth
```

### Programmatic Usage

```javascript
import { buildConfig } from '@homestory/config-merge-sdk';

const config = await buildConfig({
  configDir: './configs',
  environment: 'dev',
  target: 'my-app'
});
```

## Architecture

### Directory Structure

```
configs/
  _base/
    defaults/          ← Shared base configuration
    schemas/           ← Validation schemas (YAML)
  targets/
    <target-name>/     ← Target-specific configs
  env/
    dev.yaml           ← Dev environment overrides
    prod.yaml          ← Prod environment overrides
```

### Merge Order

1. Base defaults (`_base/defaults/`)
2. Target config (`targets/<name>/`)
3. Environment config (`env/<env>.yaml`)
4. Adapters (external sources)
5. Plugins (transformations)

**Later sources override earlier ones.**

## Core Concepts

### 1. Base Configuration

**Location**: `configs/_base/defaults/`

Shared configuration used by all targets. Keep minimal and common.

**Example**:
```json
// _base/defaults/app.json
{
  "enabled": true,
  "version": "2.0.0"
}
```

### 2. Targets

**Location**: `configs/targets/<name>/`

Target-specific configuration. One target = one deployment/tenant.

**Example**:
```json
// targets/acme-corp/app.json
{
  "appName": "ACME Corp",
  "features": {
    "auth": true,
    "billing": true
  }
}
```

### 3. Environments

**Location**: `configs/env/<env>.yaml`

Environment-specific overrides (dev, staging, prod).

**Example**:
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

### 4. $ref Resolution

Reference other files:

```json
{
  "database": { "$ref": "./database.json" },
  "features": { "$ref": "../shared/features.json" },
  "blogs": { "$ref": "./blog/*.json" }
}
```

**Patterns**:
- Relative path: `./file.json`, `../dir/file.json`
- Wildcard: `./articles/*.json` (loads all matching files)

### 5. Adapters

Fetch configuration from external sources.

**Built-in Adapters**:
- `envAdapter` - Environment variables
- `ssmAdapter` - AWS Systems Manager Parameter Store
- `customAdapter` - Custom logic

**Example**:
```javascript
import { buildConfig, envAdapter } from '@homestory/config-merge-sdk';

await buildConfig({
  configDir: './configs',
  adapters: [
    envAdapter({
      prefix: 'APP_',
      mapping: {
        'database.host': 'APP_DB_HOST'
      },
      priority: 100
    })
  ]
});
```

### 6. Plugins

Transform configuration after merging.

**Built-in Plugins**:
- `filterPlugin` - Include/exclude keys
- `flattenPlugin` - Flatten nested objects

**Example**:
```javascript
import { buildConfig, filterPlugin } from '@homestory/config-merge-sdk/plugins';

await buildConfig({
  configDir: './configs',
  plugins: [
    filterPlugin({
      include: ['features'],
      exclude: ['internal']
    })
  ]
});
```

## Common Patterns

### Pattern 1: Single Application with Environments

```
configs/
  _base/defaults/
    app.json
  targets/
    default/           ← Main app config
      app.json
  env/
    dev.yaml           ← Dev overrides
    prod.yaml          ← Prod overrides
```

**Build**:
```bash
config-merge-sdk build --target default --env dev
config-merge-sdk build --target default --env prod
```

### Pattern 2: Multi-tenant SaaS

```
configs/
  _base/defaults/
    app.json           ← Shared config
  targets/
    tenant-a/
      branding.json
      features.json
    tenant-b/
      branding.json
      features.json
```

**Build**:
```bash
config-merge-sdk build --target tenant-a --env prod
config-merge-sdk build --target tenant-b --env prod
```

### Pattern 3: Modular Configuration

```
configs/
  targets/
    my-app/
      layout/
        header.json
        footer.json
      pages/
        home.json
        about.json
      features/
        auth.json
        billing.json
```

**SDK recursively loads all JSON/YAML files.**

### Pattern 4: Content Management

Split large config files:

```
configs/
  targets/
    default/
      pages/
        blog/
          articles/
            article-1.json
            article-2.json
            article-3.json
          index.json      ← References articles
```

```json
// pages/blog/index.json
{
  "articles": { "$ref": "./articles/*.json" }
}
```

## Agent Guidelines

### When to Use config-merge-sdk

✅ **Use when**:
- Managing configuration for multiple environments
- Multi-tenant applications
- Large configuration files that need splitting
- Configuration from multiple sources (files, env vars, AWS SSM)
- Need validation and type checking

❌ **Don't use when**:
- Simple single-file config is sufficient
- No environment differences
- Real-time config updates needed (this is build-time only)

### Scaffolding New Projects

**Step 1**: Initialize
```bash
config-merge-sdk init
```

**Step 2**: Create target
```bash
config-merge-sdk init target my-app
```

**Step 3**: Add configuration files
```bash
# Edit configs/targets/my-app/app.json
```

**Step 4**: Build
```bash
config-merge-sdk build --target my-app --env dev
```

### Migrating Existing Configs

**Problem**: Large monolithic `config.json` (10,000+ lines)

**Solution**: Split using config-merge-sdk

**Steps**:

1. **Analyze structure**
   ```javascript
   const config = require('./config.json');
   console.log(Object.keys(config)); // ['layout', 'pages', ...]
   ```

2. **Create split script**
   ```javascript
   // scripts/split-config.js
   const fs = require('fs');
   const config = require('./config.json');
   
   // Write layout
   fs.writeFileSync(
     './configs/targets/default/layout.json',
     JSON.stringify(config.layout, null, 2)
   );
   
   // Write pages
   for (const [key, page] of Object.entries(config.pages)) {
     fs.writeFileSync(
       `./configs/targets/default/pages/${key}.json`,
       JSON.stringify(page, null, 2)
     );
   }
   ```

3. **Build script**
   ```javascript
   // scripts/build-config.js
   const { buildConfig } = require('@homestory/config-merge-sdk');
   
   async function build() {
     const result = await buildConfig({
       configDir: './configs',
       target: 'default',
       environment: process.env.NODE_ENV || 'dev'
     });
     
     fs.writeFileSync(
       './config.json',
       JSON.stringify(result.default, null, 2)
     );
   }
   ```

4. **Update package.json**
   ```json
   {
     "scripts": {
       "config:split": "node scripts/split-config.js",
       "config:build": "node scripts/build-config.js",
       "prebuild": "npm run config:build"
     }
   }
   ```

### Testing Configurations

```javascript
const { buildConfig } = require('@homestory/config-merge-sdk');
const assert = require('assert');

async function test() {
  const result = await buildConfig({
    configDir: './configs',
    target: 'my-app',
    environment: 'dev'
  });
  
  const config = result['my-app'];
  
  // Assertions
  assert(config.appName, 'appName is required');
  assert(config.database.host, 'database.host is required');
  assert(config.features.auth === true, 'auth should be enabled');
  
  console.log('✅ Config validation passed');
}

test();
```

### Debugging

**Enable debug output**:
```javascript
const result = await buildConfig({
  configDir: './configs',
  target: 'my-app',
  environment: 'dev'
});

console.log('Base config:', result['my-app']._base);
console.log('Target config:', result['my-app']._target);
console.log('Env config:', result['my-app']._env);
console.log('Final config:', result['my-app']);
```

**Common issues**:

1. **Config not found**
   ```
   Error: Target "my-app" not found
   ```
   Check: `ls configs/targets/my-app`

2. **$ref not resolving**
   ```
   Error: Cannot resolve reference
   ```
   Check: File exists, path is correct, basePath is set

3. **Merge not working**
   ```
   Config value not overriding
   ```
   Check: Merge order, arrayMergeStrategy

## API Quick Reference

### buildConfig(options)

```typescript
interface BuildConfigOptions {
  configDir: string;           // Base config directory
  baseDir?: string;            // Default: '_base'
  targetsDir?: string;         // Default: 'targets'
  envDir?: string;             // Default: 'env'
  defaultsDir?: string;        // Default: 'defaults'
  environment: string;         // e.g., 'dev', 'prod'
  target?: string;             // Target name (optional)
  output?: string;             // Output file path (optional)
  adapters?: ConfigAdapter[];  // External sources
  plugins?: ConfigPlugin[];    // Transformations
  mergeOptions?: {
    arrayMergeStrategy?: 'concat' | 'replace';
  };
  refOptions?: {
    basePath?: string;
    maxDepth?: number;
  };
}
```

### deepMerge(target, source, options)

```typescript
function deepMerge(
  target: object,
  source: object,
  options?: {
    arrayMergeStrategy?: 'concat' | 'replace';
  }
): object;
```

### resolveRefs(config, options)

```typescript
function resolveRefs(
  config: object,
  options?: {
    basePath?: string;
    maxDepth?: number;
  }
): object;
```

## Best Practices

### 1. Keep Base Minimal

Only put truly shared config in `_base/defaults/`.

✅ **Good**:
```json
// _base/defaults/app.json
{
  "enabled": true,
  "version": "2.0.0"
}
```

❌ **Bad**:
```json
// _base/defaults/app.json (too specific)
{
  "appName": "ACME Corp",
  "database": {
    "host": "localhost"
  }
}
```

### 2. Use $ref for Repeated Content

✅ **Good**:
```json
{
  "features": { "$ref": "../shared/features.json" }
}
```

❌ **Bad**: Copy-paste same content across targets

### 3. Organize by Domain

```
targets/my-app/
  auth/
    providers.json
    settings.json
  database/
    connections.json
  features/
    billing.json
```

### 4. Document Schema

```yaml
# _base/schemas/app.yaml
app:
  name: string!
  version: string!
  enabled: boolean
```

### 5. Version Control

Commit:
- ✅ `configs/` directory
- ✅ Build scripts
- ✅ `config-merge-sdk.config.js`

Don't commit:
- ❌ `output/` directory
- ❌ Generated config files (if built at runtime)

## Integration Examples

### Next.js

```javascript
// next.config.js
const { buildConfig } = require('@homestory/config-merge-sdk');

async function getConfig() {
  const result = await buildConfig({
    configDir: './configs',
    target: 'default',
    environment: process.env.NODE_ENV
  });
  
  return result.default;
}

module.exports = async () => {
  const config = await getConfig();
  
  return {
    env: {
      APP_CONFIG: JSON.stringify(config)
    }
  };
};
```

### Express

```javascript
// server.js
const { buildConfig } = require('@homestory/config-merge-sdk');

async function startServer() {
  const result = await buildConfig({
    configDir: './configs',
    target: 'api',
    environment: process.env.NODE_ENV
  });
  
  const config = result.api;
  
  const app = express();
  app.set('config', config);
  app.listen(config.port);
}
```

### Docker

```dockerfile
# Dockerfile
FROM node:20
WORKDIR /app

COPY package*.json ./
RUN npm install

COPY configs/ ./configs/
RUN npx config-merge-sdk build --env prod --output ./config.json

COPY . .
CMD ["node", "server.js"]
```

## Troubleshooting Checklist

- [ ] Is `configs/` directory present?
- [ ] Does `configs/targets/<target>/` exist?
- [ ] Are JSON files valid?
- [ ] Is `basePath` set for $ref resolution?
- [ ] Are adapters in correct priority order?
- [ ] Is environment file present? (`env/<env>.yaml`)
- [ ] Are file permissions correct?
- [ ] Is Node.js version >= 20?

## Related Resources

- [README.md](./README.md) - User documentation
- [API Reference](./docs/api.md) - Detailed API docs
- [Examples](./examples/) - Usage examples

## Questions?

Check:
1. README.md for usage
2. Examples in codebase
3. Tests for edge cases
4. GitHub issues

---

**Remember**: config-merge-sdk is for **build-time** configuration merging, not runtime config updates.
