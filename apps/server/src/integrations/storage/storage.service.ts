import { Inject, Injectable, Logger } from '@nestjs/common';
import { STORAGE_DRIVER_TOKEN } from './constants/storage.constants';
import { StorageDriver } from './interfaces';
import { Readable } from 'stream';

/**
 * LT4-Fork: externer Speicher. Liegt eine Datei auf einem externen Ziel,
 * liefert locate() die Zugriffe dafür; sonst null (Hauptspeicher).
 */
export interface Lt4ExternalFile {
  read(): Promise<Buffer>;
  readStream(): Promise<Readable>;
  readRangeStream(range: { start: number; end: number }): Promise<Readable>;
  exists(): Promise<boolean>;
  delete(): Promise<void>;
  copyTo(toFilePath: string): Promise<void>;
}

export interface Lt4StorageRouter {
  locate(filePath: string): Promise<Lt4ExternalFile | null>;
  /** Vor dem Schreiben: alte Auslagerung desselben Pfads aufheben. */
  beforeWrite(filePath: string): Promise<void>;
  /** Nach dem Schreiben: ggf. automatisch auslagern (im Hintergrund). */
  afterWrite(filePath: string): void;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  constructor(
    @Inject(STORAGE_DRIVER_TOKEN) private storageDriver: StorageDriver,
  ) { }

  // LT4-Fork: externer Speicher (lt4/external-storage)
  private lt4Router: Lt4StorageRouter | null = null;

  setLt4Router(router: Lt4StorageRouter | null) {
    this.lt4Router = router;
  }

  /** Direkter Zugriff auf den Hauptspeicher (ohne Umleitung), für das Verschieben. */
  getLt4InternalDriver(): StorageDriver {
    return this.storageDriver;
  }

  async upload(filePath: string, fileContent: Buffer | Readable) {
    await this.lt4Router?.beforeWrite(filePath);
    await this.storageDriver.upload(filePath, fileContent);
    this.logger.debug(`File uploaded successfully. Path: ${filePath}`);
    this.lt4Router?.afterWrite(filePath);
  }

  async uploadStream(filePath: string, fileContent: Readable, options?: { recreateClient?: boolean }) {
    await this.lt4Router?.beforeWrite(filePath);
    await this.storageDriver.uploadStream(filePath, fileContent, options);
    this.logger.debug(`File uploaded successfully. Path: ${filePath}`);
    this.lt4Router?.afterWrite(filePath);
  }

  async copy(fromFilePath: string, toFilePath: string) {
    const ext = await this.lt4Router?.locate(fromFilePath);
    if (ext) {
      await ext.copyTo(toFilePath);
      this.logger.debug(`File copied on external storage. Path: ${toFilePath}`);
      return;
    }
    await this.lt4Router?.beforeWrite(toFilePath);
    await this.storageDriver.copy(fromFilePath, toFilePath);
    this.logger.debug(`File copied successfully. Path: ${toFilePath}`);
    this.lt4Router?.afterWrite(toFilePath);
  }

  async read(filePath: string): Promise<Buffer> {
    const ext = await this.lt4Router?.locate(filePath);
    if (ext) return ext.read();
    return this.storageDriver.read(filePath);
  }

  async readStream(filePath: string): Promise<Readable> {
    const ext = await this.lt4Router?.locate(filePath);
    if (ext) return ext.readStream();
    return this.storageDriver.readStream(filePath);
  }

  async readRangeStream(
    filePath: string,
    range: { start: number; end: number },
  ): Promise<Readable> {
    const ext = await this.lt4Router?.locate(filePath);
    if (ext) return ext.readRangeStream(range);
    return this.storageDriver.readRangeStream(filePath, range);
  }

  async exists(filePath: string): Promise<boolean> {
    const ext = await this.lt4Router?.locate(filePath);
    if (ext) return ext.exists();
    return this.storageDriver.exists(filePath);
  }

  async getSignedUrl(path: string, expireIn: number): Promise<string> {
    return this.storageDriver.getSignedUrl(path, expireIn);
  }

  getUrl(filePath: string): string {
    return this.storageDriver.getUrl(filePath);
  }

  async delete(filePath: string): Promise<void> {
    const ext = await this.lt4Router?.locate(filePath);
    if (ext) {
      await ext.delete();
      // Reste im Hauptspeicher (z. B. abgebrochenes Verschieben) mit entfernen
      await this.storageDriver.delete(filePath).catch(() => undefined);
      return;
    }
    await this.storageDriver.delete(filePath);
  }

  getDriverName(): string {
    return this.storageDriver.getDriverName();
  }
}
