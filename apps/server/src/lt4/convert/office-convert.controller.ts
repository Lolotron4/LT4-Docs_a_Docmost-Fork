// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dateien umwandeln: optionaler Office-Dienst für Word/ODT/PowerPoint/Excel -> PDF.
// Die übrigen Umwandlungen (PDF <-> Bilder, PDF -> Word, Word -> PDF einfach)
// laufen im Browser. Mit LT4_OFFICE_URL (Gotenberg mit LibreOffice, siehe
// docs/lt4/dateien-umwandeln.md) sehen Word-Dateien im PDF fast wie im Original aus.
import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import * as bytes from 'bytes';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { User } from '@docmost/db/types/entity.types';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import {
  isOfficeConvertible,
  officeServiceUrl,
  pdfFileName,
} from './office-convert.util';

/** Gleichzeitige Umwandlungen begrenzen, damit LibreOffice den Server nicht auslastet. */
const MAX_PARALLEL = 2;
const TIMEOUT_MS = 180_000;

@UseGuards(JwtAuthGuard)
@Controller('lt4-convert')
export class OfficeConvertController {
  private readonly logger = new Logger(OfficeConvertController.name);
  private running = 0;

  constructor(private readonly env: EnvironmentService) {}

  /** Was der Server zusätzlich kann. */
  @HttpCode(HttpStatus.OK)
  @Post('info')
  info() {
    return { office: !!officeServiceUrl() };
  }

  /** multipart/form-data: file -> PDF */
  @HttpCode(HttpStatus.OK)
  @Post('office-to-pdf')
  @UseInterceptors(FileInterceptor)
  async officeToPdf(@Req() req: any, @Res() res: FastifyReply, @AuthUser() user: User) {
    const base = officeServiceUrl();
    if (!base) throw new ServiceUnavailableException('Office conversion is not set up');

    const limit = bytes(this.env.getFileUploadSizeLimit()) ?? 50 * 1024 * 1024;
    let file: any = null;
    try {
      file = await req.file({ limits: { fileSize: limit, files: 1, fields: 0 } });
    } catch (err: any) {
      if (err?.statusCode === 413) throw new PayloadTooLargeException('File too large');
      this.logger.warn(err?.message);
    }
    if (!file) throw new BadRequestException('No file');
    const name: string = String(file.filename || 'dokument');
    if (!isOfficeConvertible(name)) throw new BadRequestException('Unsupported file type');

    let data: Buffer;
    try {
      data = await file.toBuffer();
    } catch (err: any) {
      if (err?.statusCode === 413 || file.file?.truncated) throw new PayloadTooLargeException('File too large');
      throw new BadRequestException('Upload failed');
    }
    if (file.file?.truncated) throw new PayloadTooLargeException('File too large');

    if (this.running >= MAX_PARALLEL) {
      throw new ServiceUnavailableException('Too many conversions at the same time, please try again shortly');
    }
    this.running++;
    const started = Date.now();
    try {
      const form = new FormData();
      form.append('files', new Blob([new Uint8Array(data)]), name);
      const response = await fetch(`${base}/forms/libreoffice/convert`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        const text = (await response.text().catch(() => '')).slice(0, 300);
        this.logger.warn(`Office-Umwandlung fehlgeschlagen (${response.status}): ${text}`);
        throw new BadRequestException('The file could not be converted');
      }
      const pdf = Buffer.from(await response.arrayBuffer());
      this.logger.log(
        `Office -> PDF für ${user.id}: ${Math.round(data.length / 1024)} KB in ${Date.now() - started} ms`,
      );
      res.headers({
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="' + encodeURIComponent(pdfFileName(name)) + '"',
        'Cache-Control': 'no-store',
      });
      res.send(pdf);
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      this.logger.warn(`Office-Dienst nicht erreichbar: ${err?.message ?? err}`);
      throw new ServiceUnavailableException('The office service is not reachable');
    } finally {
      this.running--;
    }
  }
}
