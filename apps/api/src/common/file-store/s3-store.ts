import { openAsBlob } from 'node:fs';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { AwsClient } from 'aws4fetch';
import type { FileStore } from './file-store.js';

export interface S3Settings {
  /** Without the bucket, such as https://<account>.r2.cloudflarestorage.com */
  endpoint: string;
  bucket: string;
  region: string;
  keyId: string;
  secret: string;
}

const XML_LETTERS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const fromXml = (text: string) => text.replace(/&(\w+);/g, (all, name) => XML_LETTERS[name] ?? all);

/** Any S3-compatible storage. The bucket stays private: people get files only through the API. */
export class S3Store implements FileStore {
  private readonly client: AwsClient;
  private readonly root: string;

  constructor({ endpoint, bucket, region, keyId, secret }: S3Settings) {
    this.client = new AwsClient({
      accessKeyId: keyId,
      secretAccessKey: secret,
      region,
      service: 's3',
      retries: 3,
    });
    this.root = `${endpoint.replace(/\/+$/, '')}/${bucket}`;
  }

  async save(key: string, content: Buffer): Promise<void> {
    await this.put(key, new Uint8Array(content));
  }

  async saveFile(key: string, file: string): Promise<void> {
    await this.put(key, await openAsBlob(file));
  }

  async open(key: string): Promise<Readable> {
    const { body } = await this.send('GET', this.address(key));
    return Readable.fromWeb(body as ReadableStream);
  }

  async remove(key: string): Promise<void> {
    await this.send('DELETE', this.address(key));
  }

  async list(prefix = ''): Promise<string[]> {
    const keys: string[] = [];
    let next: string | undefined;
    do {
      const query = new URLSearchParams({ 'list-type': '2', prefix });
      if (next) query.set('continuation-token', next);
      const xml = await (await this.send('GET', `${this.root}?${query}`)).text();
      for (const [, key] of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(fromXml(key!));
      const token = /<NextContinuationToken>([^<]*)</.exec(xml)?.[1];
      next = token && fromXml(token);
    } while (next);
    return keys;
  }

  private address(key: string): string {
    return `${this.root}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  private async put(key: string, body: Uint8Array<ArrayBuffer> | Blob): Promise<void> {
    await this.send('PUT', this.address(key), body);
  }

  private async send(
    method: string,
    url: string,
    body?: Uint8Array<ArrayBuffer> | Blob,
  ): Promise<Response> {
    const response = await this.client.fetch(url, { method, body });
    if (response.ok) return response;
    // Such as "NoSuchBucket" or "SignatureDoesNotMatch".
    const reason = /<Code>([^<]*)</.exec(await response.text())?.[1] ?? '';
    throw new Error(`S3 answered ${response.status} ${reason} to ${method}.`);
  }
}
