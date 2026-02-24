export interface RefResolverOptions {
  strict?: boolean; // default: true
}

function getByPath(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

const REF_PATTERN = /\$([a-zA-Z_][a-zA-Z0-9_.]*)/;

function isRefString(value: string): boolean {
  return REF_PATTERN.test(value);
}

function resolveString(
  value: string,
  root: Record<string, unknown>,
  strict: boolean,
  resolving: Set<string>,
): string {
  if (!isRefString(value)) return value;

  const match = value.match(REF_PATTERN);
  if (!match) return value;

  const refPath = match[1];

  if (resolving.has(refPath)) {
    throw new Error(`Circular reference detected: ${[...resolving, refPath].join(' -> ')}`);
  }

  const resolved = getByPath(root, refPath);

  if (resolved === undefined) {
    if (strict) {
      throw new Error(`Unresolved reference: $${refPath}`);
    }
    return value;
  }

  const refLiteral = `$${refPath}`;
  if (value === refLiteral) {
    const resolvedStr = typeof resolved === 'string' ? resolved : String(resolved);
    if (typeof resolved === 'string' && isRefString(resolved)) {
      resolving.add(refPath);
      const result = resolveString(resolved, root, strict, resolving);
      resolving.delete(refPath);
      return result;
    }
    return resolvedStr;
  }

  // Partial replacement: $env.apiUrl/listings -> http://api.dev/listings
  const resolvedStr = typeof resolved === 'string' ? resolved : String(resolved);
  let finalResolved = resolvedStr;
  if (typeof resolved === 'string' && isRefString(resolved)) {
    resolving.add(refPath);
    finalResolved = resolveString(resolved, root, strict, resolving);
    resolving.delete(refPath);
  }
  return value.replace(refLiteral, finalResolved);
}

function resolveValue(
  value: unknown,
  root: Record<string, unknown>,
  strict: boolean,
  resolving: Set<string>,
): unknown {
  if (typeof value === 'string') {
    return resolveString(value, root, strict, resolving);
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveValue(item, root, strict, resolving));
  }
  if (typeof value === 'object' && value !== null) {
    return resolveObject(value as Record<string, unknown>, root, strict, resolving);
  }
  return value;
}

function resolveObject(
  obj: Record<string, unknown>,
  root: Record<string, unknown>,
  strict: boolean,
  resolving: Set<string>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    result[key] = resolveValue(value, root, strict, resolving);
  }
  return result;
}

export function resolveRefs(
  config: Record<string, unknown>,
  options: RefResolverOptions = {},
): Record<string, unknown> {
  const { strict = true } = options;
  return resolveObject(config, config, strict, new Set());
}
