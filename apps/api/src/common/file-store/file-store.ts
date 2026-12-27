import type { Readable } from 'node:stream';

/** A place for files: a folder or an S3 bucket. A key looks like a path, such as "company/a.jpg". */
export interface FileStore {
  save(key: string, content: Buffer): Promise<void>;
  /** For a large file that is already on the disk. */
  saveFile(key: string, file: string): Promise<void>;
  open(key: string): Promise<Readable>;
  remove(key: string): Promise<void>;
  /** All keys that start with the prefix. */
  list(prefix?: string): Promise<string[]>;
}

/** A stored file never changes, so only the missing ones are copied. */
export async function copyMissing(from: FileStore, to: FileStore): Promise<void> {
  const known = new Set(await to.list());
  for (const key of await from.list()) {
    if (known.has(key)) continue;
    const chunks: Buffer[] = [];
    for await (const chunk of await from.open(key)) chunks.push(chunk as Buffer);
    await to.save(key, Buffer.concat(chunks));
  }
}

/** One folder of a store as a store of its own. The folder ends with "/". */
export function within(store: FileStore, folder: string): FileStore {
  return {
    save: (key, content) => store.save(folder + key, content),
    saveFile: (key, file) => store.saveFile(folder + key, file),
    open: (key) => store.open(folder + key),
    remove: (key) => store.remove(folder + key),
    list: async (prefix = '') =>
      (await store.list(folder + prefix)).map((key) => key.slice(folder.length)),
  };
}
