import type { CAC } from 'cac';
import { join, dirname } from 'node:path';
import { readdir, readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const __dirname_cli = dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = join(__dirname_cli, '..', 'templates');

async function copyTemplate(
  templateDir: string,
  targetDir: string,
  replacements: Record<string, string>,
): Promise<string[]> {
  const createdFiles: string[] = [];
  await mkdir(targetDir, { recursive: true });

  const entries = await readdir(templateDir);
  for (const entry of entries) {
    const srcPath = join(templateDir, entry);
    const destPath = join(targetDir, entry);
    const entryStat = await stat(srcPath);

    if (entryStat.isDirectory()) {
      const nested = await copyTemplate(srcPath, destPath, replacements);
      createdFiles.push(...nested);
    } else {
      let content = await readFile(srcPath, 'utf-8');
      for (const [placeholder, value] of Object.entries(replacements)) {
        content = content.replaceAll(`{{${placeholder}}}`, value);
      }
      await writeFile(destPath, content, 'utf-8');
      createdFiles.push(destPath);
    }
  }

  return createdFiles;
}

export function registerInitCommand(cli: CAC): void {
  cli
    .command('init tenant <name>', 'Scaffold a new tenant from blueprint')
    .option('--dir <dir>', 'Target directory', { default: './configs/tenants' })
    .action(async (name: string, options: { dir: string }) => {
      const targetDir = join(options.dir, name);

      try {
        await stat(targetDir);
        console.error(`Error: Directory already exists: ${targetDir}`);
        process.exit(1);
      } catch {
        // Directory doesn't exist - good
      }

      try {
        const templateDir = join(TEMPLATES_DIR, 'tenant');
        const createdFiles = await copyTemplate(templateDir, targetDir, {
          tenantName: name,
        });

        console.log(`Scaffolded tenant "${name}" at ${targetDir}`);
        console.log(`Created ${createdFiles.length} file(s):`);
        for (const file of createdFiles) {
          console.log(`  + ${file}`);
        }
      } catch (e) {
        console.error(`Scaffold failed: ${(e as Error).message}`);
        process.exit(1);
      }
    });
}
