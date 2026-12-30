import { File, Paths } from 'expo-file-system';

const fileOf = (name: string) => new File(Paths.document, name);

/** Files only this app can read. They stay until the app removes them. */
export const disk = {
  read: async (name: string): Promise<string | null> => {
    const file = fileOf(name);
    return file.exists ? file.text() : null;
  },
  /** First next to the old file, so a phone that goes off halfway keeps the old one. */
  write: async (name: string, text: string): Promise<void> => {
    const next = fileOf(`${name}.new`);
    next.create({ overwrite: true });
    await next.write(text);
    await next.move(fileOf(name), { overwrite: true });
  },
  /** The cache folder, where the camera saves, may be emptied by the phone at any time. */
  keepCopy: async (uri: string, name: string): Promise<void> => {
    await new File(uri).copy(fileOf(name), { overwrite: true });
  },
  uriOf: (name: string): string => fileOf(name).uri,
  remove: async (name: string): Promise<void> => {
    const file = fileOf(name);
    if (file.exists) file.delete();
  },
};
