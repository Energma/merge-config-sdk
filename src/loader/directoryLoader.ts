import { readdir, stat } from 'node:fs/promises';
import { join, basename, extname } from 'node:path';
import { loadFile } from './fileLoader';

const SUPPORTED_EXTENSIONS = new Set(['.json', '.yaml', '.yml']);

export async function loadDirectory(
  dirPath: string,
): Promise<Record<string, unknown>> {
  const entries = await readdir(dirPath);
  const result: Record<string, unknown> = {};

  for (const entry of entries) {
    const fullPath = join(dirPath, entry);
    const entryStat = await stat(fullPath);

    if (entryStat.isDirectory()) {
      result[entry] = await loadDirectory(fullPath);
    } else if (entryStat.isFile() && SUPPORTED_EXTENSIONS.has(extname(entry).toLowerCase())) {
      const key = basename(entry, extname(entry));
      result[key] = await loadFile(fullPath);
    }
  }

  return result;
}

export async function listSubdirectories(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath);
  const dirs: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dirPath, entry);
    const entryStat = await stat(fullPath);
    if (entryStat.isDirectory()) {
      dirs.push(entry);
    }
  }

  return dirs;
}
