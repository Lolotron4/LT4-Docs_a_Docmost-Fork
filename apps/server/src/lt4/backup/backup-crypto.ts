// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Verschlüsselte Sicherungen (.lt4backup).
//
// Aufbau der Datei:
//   8 Byte   Kennung "LT4BKUP1"
//   4 Byte   Länge des Kopfs (big endian)
//   Kopf     JSON im Klartext: Angaben für die Liste und Parameter für scrypt
//   Blöcke   je bis zu 1 MiB der tar.gz, AES-256-GCM, dahinter 16 Byte Prüfwert
//
// Der Schlüssel entsteht per scrypt aus dem Passwort und einem Salt pro Datei.
// Nonce = Blocknummer + Kennzeichen für den letzten Block, dazu geht der Kopf in
// jeden Prüfwert ein. Vertauschte, fehlende oder veränderte Teile fallen so auf.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from 'node:crypto';
import * as fs from 'node:fs';
import * as fsp from 'node:fs/promises';
import { Readable, Transform, TransformCallback } from 'node:stream';

const MAGIC = Buffer.from('LT4BKUP1', 'ascii');
const CHUNK = 1024 * 1024;
const TAG = 16;
const MAX_HEADER = 64 * 1024;
const DEFAULT_KDF = { N: 2 ** 16, r: 8, p: 1 };

export const WRONG_PASSWORD = 'Wrong password for this backup';
export const PASSWORD_NEEDED = 'This backup is encrypted. Please enter its password.';
const DAMAGED = 'The backup is damaged or was changed';

interface Header {
  v: 1;
  kdf: { name: 'scrypt'; N: number; r: number; p: number; salt: string };
  /** Angaben für die Liste (ohne Namen von Personen) */
  manifest: Record<string, unknown>;
}

interface OpenHeader {
  header: Header;
  /** Anfang der Blöcke in der Datei */
  offset: number;
  aad: Buffer;
}

function deriveKey(password: string, kdf: Header['kdf']): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(
      password.normalize('NFKC'),
      Buffer.from(kdf.salt, 'base64'),
      32,
      { N: kdf.N, r: kdf.r, p: kdf.p, maxmem: 512 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}

function nonce(index: number, final: boolean): Buffer {
  const b = Buffer.alloc(12);
  b.writeUInt32BE(index, 7);
  b[11] = final ? 1 : 0;
  return b;
}

function open(key: Buffer, aad: Buffer, index: number, final: boolean, block: Buffer): Buffer {
  if (block.length < TAG) throw new Error(DAMAGED);
  const d = createDecipheriv('aes-256-gcm', key, nonce(index, final), { authTagLength: TAG });
  d.setAAD(aad);
  d.setAuthTag(block.subarray(block.length - TAG));
  return Buffer.concat([d.update(block.subarray(0, block.length - TAG)), d.final()]);
}

/** Teilt den Datenstrom in Blöcke fester Größe; der letzte Block ist als solcher bekannt. */
abstract class BlockTransform extends Transform {
  private parts: Buffer[] = [];
  private length = 0;
  private index = 0;

  constructor(private readonly blockSize: number) {
    super();
  }

  protected abstract block(index: number, final: boolean, data: Buffer): Buffer;

  _transform(data: Buffer, _enc: BufferEncoding, done: TransformCallback) {
    try {
      this.parts.push(data);
      this.length += data.length;
      if (this.length > this.blockSize) {
        const all = Buffer.concat(this.parts);
        let at = 0;
        // Nur wenn danach noch etwas kommt, ist es sicher nicht der letzte Block
        while (all.length - at > this.blockSize) {
          this.push(this.block(this.index++, false, all.subarray(at, at + this.blockSize)));
          at += this.blockSize;
        }
        this.parts = [all.subarray(at)];
        this.length = all.length - at;
      }
      done();
    } catch (err) {
      done(err as Error);
    }
  }

  _flush(done: TransformCallback) {
    try {
      done(null, this.block(this.index, true, Buffer.concat(this.parts)));
    } catch (err) {
      done(err as Error);
    }
  }
}

class EncryptStream extends BlockTransform {
  constructor(
    private readonly key: Buffer,
    private readonly aad: Buffer,
    start: Buffer,
  ) {
    super(CHUNK);
    this.push(start);
  }

  protected block(index: number, final: boolean, data: Buffer) {
    const c = createCipheriv('aes-256-gcm', this.key, nonce(index, final), { authTagLength: TAG });
    c.setAAD(this.aad);
    return Buffer.concat([c.update(data), c.final(), c.getAuthTag()]);
  }
}

class DecryptStream extends BlockTransform {
  constructor(
    private readonly key: Buffer,
    private readonly aad: Buffer,
  ) {
    super(CHUNK + TAG);
  }

  protected block(index: number, final: boolean, data: Buffer) {
    try {
      return open(this.key, this.aad, index, final, data);
    } catch {
      throw new Error(DAMAGED);
    }
  }
}

/** Verschlüsselt eine tar.gz. Der Kopf mit `manifest` bleibt lesbar, aber geschützt. */
export async function encryptStream(password: string, manifest: Record<string, unknown>): Promise<Transform> {
  const header: Header = {
    v: 1,
    kdf: { name: 'scrypt', ...DEFAULT_KDF, salt: randomBytes(16).toString('base64') },
    manifest,
  };
  const json = Buffer.from(JSON.stringify(header), 'utf8');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(json.length);
  const start = Buffer.concat([MAGIC, length, json]);
  const key = await deriveKey(password, header.kdf);
  return new EncryptStream(key, createHash('sha256').update(start).digest(), start);
}

export async function isEncrypted(file: string): Promise<boolean> {
  const fh = await fsp.open(file, 'r');
  try {
    const b = Buffer.alloc(MAGIC.length);
    const { bytesRead } = await fh.read(b, 0, b.length, 0);
    return bytesRead === MAGIC.length && b.equals(MAGIC);
  } finally {
    await fh.close();
  }
}

async function readHeader(file: string): Promise<OpenHeader> {
  const fh = await fsp.open(file, 'r');
  try {
    const intro = Buffer.alloc(MAGIC.length + 4);
    await fh.read(intro, 0, intro.length, 0);
    const length = intro.readUInt32BE(MAGIC.length);
    if (!intro.subarray(0, MAGIC.length).equals(MAGIC) || length > MAX_HEADER) throw new Error(DAMAGED);
    const json = Buffer.alloc(length);
    await fh.read(json, 0, length, intro.length);
    let header: Header;
    try {
      header = JSON.parse(json.toString('utf8'));
    } catch {
      throw new Error(DAMAGED);
    }
    const k = header?.kdf;
    // Grenzen, damit eine fremde Datei den Server nicht minutenlang rechnen lässt
    const sane =
      header?.v === 1 &&
      k?.name === 'scrypt' &&
      [k.N, k.r, k.p].every((n) => Number.isInteger(n) && n > 0) &&
      k.N <= 2 ** 18 && k.r <= 8 && k.p <= 4 &&
      typeof k.salt === 'string';
    if (!sane) throw new Error('This backup was made by a newer LT4 version. Please update first.');
    return {
      header,
      offset: intro.length + length,
      aad: createHash('sha256').update(intro).update(json).digest(),
    };
  } finally {
    await fh.close();
  }
}

/** Angaben für die Liste, ohne Passwort. Echt sind sie erst nach dem Entschlüsseln. */
export async function readEncryptedManifest(file: string): Promise<any> {
  return (await readHeader(file)).header.manifest;
}

/** Entschlüsselt nur den ersten Block: passt das Passwort? */
export async function passwordFits(file: string, password: string): Promise<boolean> {
  const { header, offset, aad } = await readHeader(file);
  const key = await deriveKey(password, header.kdf);
  const fh = await fsp.open(file, 'r');
  try {
    const rest = (await fh.stat()).size - offset;
    const block = Buffer.alloc(Math.max(0, Math.min(rest, CHUNK + TAG)));
    await fh.read(block, 0, block.length, offset);
    open(key, aad, 0, rest <= CHUNK + TAG, block);
    return true;
  } catch {
    return false;
  } finally {
    await fh.close();
  }
}

/** Die entschlüsselte tar.gz als Datenstrom. */
export async function decryptFile(file: string, password: string): Promise<Readable> {
  const { header, offset, aad } = await readHeader(file);
  const key = await deriveKey(password, header.kdf);
  const source = fs.createReadStream(file, { start: offset });
  const out = new DecryptStream(key, aad);
  source.on('error', (err) => out.destroy(err));
  out.on('close', () => source.destroy());
  return source.pipe(out);
}
