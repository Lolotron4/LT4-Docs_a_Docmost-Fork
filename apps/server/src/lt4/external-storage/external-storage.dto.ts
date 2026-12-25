// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { STORAGE_TYPES } from './providers/types';
import { FILE_KINDS } from './storage-settings';

export class TargetIdDto {
  @IsUUID()
  targetId: string;
}

export class HostKeyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  host: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number;
}

export class SaveTargetDto {
  @IsOptional()
  @IsUUID()
  targetId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsIn(STORAGE_TYPES as unknown as string[])
  type?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class UpdateStorageSettingsDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  autoTargetId?: string | null;

  @IsOptional()
  @IsArray()
  @IsIn(FILE_KINDS as unknown as string[], { each: true })
  autoKinds?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(102400)
  autoMinSizeMb?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  chatTargetId?: string | null;

  /** Sicherungen zusätzlich auf dieses Ziel kopieren (null = aus) */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  backupTargetId?: string | null;
}

export class ListFilesDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsArray()
  @IsIn(FILE_KINDS as unknown as string[], { each: true })
  kinds?: string[];

  /** all | internal | external | <Ziel-ID> */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  location?: string;

  /** Nur Dateien aus diesem Bereich */
  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minSizeMb?: number;

  @IsOptional()
  @IsIn(['size', 'newest', 'name'])
  sort?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number;
}

export class MoveFilesDto {
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  attachmentIds: string[];

  /** internal oder Ziel-ID */
  @IsString()
  @MaxLength(40)
  to: string;
}

export class BulkMoveDto extends ListFilesDto {
  @IsOptional()
  @IsIn(['pages', 'chat', 'all'])
  area?: 'pages' | 'chat' | 'all';

  @IsString()
  @MaxLength(40)
  to: string;
}
