import type { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { createStore, readS3Settings } from '../../common/file-store/s3-settings.js';
import { env } from '../../config/env.js';

/**
 * Keeps uploaded files on the disk of the server, or in S3 when STORAGE_S3_… is set. Files are
 * private: only a route that checks the permission may send one.
 */
@Injectable()
export class StorageService {
  private readonly store = createStore(readS3Settings('STORAGE_S3'), env.STORAGE_DIR);

  save(key: string, content: Buffer): Promise<void> {
    return this.store.save(key, content);
  }

  open(key: string): Promise<Readable> {
    return this.store.open(key);
  }

  remove(key: string): Promise<void> {
    return this.store.remove(key);
  }
}
