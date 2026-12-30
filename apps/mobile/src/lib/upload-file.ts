import { File } from 'expo-file-system';

/** A file of this phone as a part of a form. */
export const uploadFile = async (uri: string): Promise<Blob> => new File(uri) as unknown as Blob;
