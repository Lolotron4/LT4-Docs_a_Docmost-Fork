// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// S3-kompatibel: Hetzner Object Storage, MinIO, Backblaze B2, Wasabi, Cloudflare R2, AWS …
import { Readable } from 'stream';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { ExternalProvider, ExternalStorageError, TargetConfig, TEST_FILE, joinKey } from './types';

function wrap(err: any, what: string): never {
  const status = err?.$metadata?.httpStatusCode;
  const missing = status === 404 || err?.name === 'NoSuchKey' || err?.name === 'NotFound';
  throw new ExternalStorageError(`${what}: ${err?.name ?? ''} ${err?.message ?? ''}`.trim(), !missing, status);
}

export class S3Provider implements ExternalProvider {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(private readonly cfg: TargetConfig) {
    if (!cfg.bucket) throw new ExternalStorageError('Bucket fehlt', false);
    if (!cfg.accessKeyId || !cfg.secretAccessKey) {
      throw new ExternalStorageError('Zugangsschlüssel fehlen', false);
    }
    this.bucket = cfg.bucket;
    this.client = new S3Client({
      region: cfg.region || 'auto',
      endpoint: cfg.endpoint || undefined,
      forcePathStyle: !!cfg.forcePathStyle,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
      requestHandler: { connectionTimeout: 15_000 } as any,
      maxAttempts: 2,
    });
  }

  private key(ref: string) {
    return joinKey(this.cfg.basePath, ref);
  }

  async put(key: string, body: Readable, _size: number, mimeType?: string) {
    try {
      await new Upload({
        client: this.client,
        params: {
          Bucket: this.bucket,
          Key: this.key(key),
          Body: body,
          ContentType: mimeType || 'application/octet-stream',
        },
      }).done();
    } catch (err) {
      wrap(err, 'Hochladen');
    }
    return key;
  }

  private async read(ref: string, range?: string) {
    try {
      const res = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: this.key(ref), Range: range }),
      );
      return res.Body as Readable;
    } catch (err) {
      wrap(err, 'Lesen');
    }
  }

  get(ref: string) {
    return this.read(ref);
  }

  getRange(ref: string, start: number, end: number) {
    return this.read(ref, `bytes=${start}-${end}`);
  }

  async exists(ref: string) {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: this.key(ref) }));
      return true;
    } catch (err: any) {
      if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NotFound') return false;
      wrap(err, 'Prüfen');
    }
  }

  async delete(ref: string) {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: this.key(ref) }));
    } catch (err) {
      wrap(err, 'Löschen');
    }
  }

  async copy(ref: string, toKey: string) {
    try {
      await this.client.send(
        new CopyObjectCommand({
          Bucket: this.bucket,
          Key: this.key(toKey),
          CopySource: `${this.bucket}/${this.key(ref).split('/').map(encodeURIComponent).join('/')}`,
        }),
      );
    } catch (err) {
      wrap(err, 'Kopieren');
    }
    return toKey;
  }

  async test() {
    const body = Buffer.from('LT4-Docs Verbindungstest');
    await this.put(TEST_FILE, Readable.from([body]), body.length, 'text/plain');
    await this.delete(TEST_FILE);
  }

  async close() {
    this.client.destroy();
  }
}
