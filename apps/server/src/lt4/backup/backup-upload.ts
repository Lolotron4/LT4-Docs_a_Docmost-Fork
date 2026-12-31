// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Hochladen einer Sicherung, gemeinsam für Einstellungen > Sicherungen und die Einrichtungsseite.
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import * as bytes from 'bytes';
import * as fs from 'node:fs';
import * as fsp from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { isEncrypted } from './backup-crypto';
import { BackupInfo, BackupService } from './backup.service';

export async function receiveBackupUpload(
  req: any,
  backups: BackupService,
  createdBy: string | null,
): Promise<BackupInfo> {
  const limitText = process.env.LT4_BACKUP_UPLOAD_LIMIT || '20gb';
  const limit = bytes(limitText);

  let file: any = null;
  try {
    file = await req.file({ limits: { fileSize: limit, files: 1, fields: 0 } });
  } catch (err: any) {
    if (err?.statusCode === 413) {
      throw new PayloadTooLargeException(`File too large (limit ${limitText})`);
    }
  }
  if (!file) throw new BadRequestException('Failed to upload file');
  if (!/\.tar\.gz$|\.tgz$|\.lt4backup$/i.test(file.filename ?? '')) {
    file.file.resume();
    throw new BadRequestException('Please upload an LT4 backup (.tar.gz or .lt4backup)');
  }

  const id = backups.newId();
  const partial = backups.newFilePath(id, false) + '.partial';
  await fsp.mkdir(backups.backupDir, { recursive: true });
  try {
    await pipeline(file.file, fs.createWriteStream(partial));
    if (file.file.truncated) {
      throw new PayloadTooLargeException(`File too large (limit ${limitText})`);
    }
    // Am Inhalt erkannt, nicht am Namen der Datei
    await fsp.rename(partial, backups.newFilePath(id, await isEncrypted(partial)));
  } catch (err: any) {
    await fsp.rm(partial, { force: true }).catch(() => undefined);
    if (err?.statusCode === 413 || err?.code === 'FST_REQ_FILE_TOO_LARGE') {
      throw new PayloadTooLargeException(`File too large (limit ${limitText})`);
    }
    throw err;
  }

  try {
    return await backups.registerUploaded(id, createdBy);
  } catch (err: any) {
    throw new BadRequestException(err?.message ?? 'Invalid backup');
  }
}
