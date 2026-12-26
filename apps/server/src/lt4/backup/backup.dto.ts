// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export const ID_PATTERN = /^lt4-backup-[0-9A-Za-z_-]+$/;

export class IdDto {
  @IsString()
  @Matches(ID_PATTERN)
  id: string;
}

export class CreateDto {
  @IsOptional()
  @IsBoolean()
  includeFiles?: boolean;
}

export class RestoreDto extends IdDto {
  @IsOptional()
  @IsBoolean()
  restoreFiles?: boolean;

  /** Nur für verschlüsselte Sicherungen; leer = gespeichertes Passwort */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;

  /** Muss "RESTORE" sein – Schutz vor versehentlichen Aufrufen. */
  @IsString()
  @IsIn(['RESTORE'])
  confirm: string;
}

export class PasswordDto {
  /** null = neue Sicherungen nicht mehr verschlüsseln */
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MinLength(10)
  @MaxLength(200)
  password: string | null;
}

export class SettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsIn(['daily', 'weekly'])
  frequency?: 'daily' | 'weekly';

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  hour?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  weekday?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timeZone?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  keep?: number;

  @IsOptional()
  @IsBoolean()
  includeFiles?: boolean;
}
