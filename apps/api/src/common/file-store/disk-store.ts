import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, open, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type { FileStore } from './file-store.js';

export class DiskStore implements FileStore {
  private readonly root: string;

  constructor(folder: string) {
    this.root = path.resolve(folder);
  }

  save(key: string, content: Buffer): Promise<void> {
    return this.add(key, (partial) => writeFile(partial, content, { mode: 0o600 }));
  }

  saveFile(key: string, file: string): Promise<void> {
    return this.add(key, (partial) => copyFile(file, partial));
  }

  async open(key: string): Promise<Readable> {
    const file = await open(this.locate(key));
    return file.createReadStream();
  }

  async remove(key: string): Promise<void> {
    await rm(this.locate(key), { force: true });
  }

  async list(prefix = ''): Promise<string[]> {
    const entries = await readdir(this.root, { recursive: true, withFileTypes: true }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      },
    );
    return entries
      .filter((entry) => entry.isFile() && !entry.name.endsWith('.partial'))
      .map((entry) => path.relative(this.root, path.join(entry.parentPath, entry.name)))
      .map((name) => name.split(path.sep).join('/'))
      .filter((key) => key.startsWith(prefix));
  }

  /** The file gets its name only when it is complete. */
  private async add(key: string, write: (partial: string) => Promise<void>): Promise<void> {
    const file = this.locate(key);
    await mkdir(path.dirname(file), { recursive: true });
    const partial = `${file}.${randomUUID()}.partial`;
    try {
      await write(partial);
      await rename(partial, file);
    } catch (error) {
      await rm(partial, { force: true });
      throw error;
    }
  }

  private locate(key: string): string {
    const file = path.resolve(this.root, key);
    if (!file.startsWith(this.root + path.sep)) throw new Error('A storage key left its folder.');
    return file;
  }
}
