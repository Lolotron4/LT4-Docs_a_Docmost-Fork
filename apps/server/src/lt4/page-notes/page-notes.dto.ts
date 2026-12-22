// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Type } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export const NOTE_VISIBILITIES = ['private', 'space', 'public'] as const;
export type NoteVisibility = (typeof NOTE_VISIBILITIES)[number];

export const NOTE_COLORS = ['yellow', 'green', 'blue', 'pink', 'purple', 'gray'] as const;
export const NOTE_MAX_LENGTH = 4000;

export class NotePositionDto {
  /** ID des Blocks (Absatz/Überschrift), an dem der Zettel hängt; null = Seitenanfang */
  @ValidateIf((o) => o.anchorId !== null)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  anchorId: string | null;

  /** Anteil der Textbreite: 0 = linker Rand, 1 = rechter Rand, darüber = Seitenrand */
  @IsNumber()
  @Min(-3)
  @Max(4)
  x: number;

  /** Abstand zur Oberkante des Blocks in Pixeln */
  @IsNumber()
  @Min(-100000)
  @Max(1000000)
  y: number;

  /** Höhe auf der ganzen Seite, falls der Block gelöscht wurde */
  @IsNumber()
  @Min(0)
  @Max(1000000)
  top: number;
}

export class NotePageDto {
  @IsUUID()
  pageId: string;
}

export class NoteIdDto {
  @IsUUID()
  noteId: string;
}

export class CreateNoteDto extends NotePageDto {
  @IsString()
  @MaxLength(NOTE_MAX_LENGTH)
  text: string;

  @IsIn(NOTE_VISIBILITIES)
  visibility: NoteVisibility;

  @IsIn(NOTE_COLORS)
  color: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotePositionDto)
  position?: NotePositionDto | null;
}

export class UpdateNoteDto extends NoteIdDto {
  @IsOptional()
  @IsString()
  @MaxLength(NOTE_MAX_LENGTH)
  text?: string;

  @IsOptional()
  @IsIn(NOTE_VISIBILITIES)
  visibility?: NoteVisibility;

  @IsOptional()
  @IsIn(NOTE_COLORS)
  color?: string;

  /** null = vom Seiteninhalt lösen (nur noch in der Leiste) */
  @IsOptional()
  @ValidateNested()
  @Type(() => NotePositionDto)
  position?: NotePositionDto | null;
}

export class GuestNotesDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  pageId: string;

  /** Nur bei veröffentlichten Bereichen (/docs/...), sonst geteilter Link */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  spaceSlug?: string;
}

export class GuestCreateNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  pageId: string;

  @IsString()
  @MaxLength(NOTE_MAX_LENGTH)
  text: string;

  @IsIn(NOTE_COLORS)
  color: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotePositionDto)
  position?: NotePositionDto | null;
}

export class GuestNoteIdDto extends NoteIdDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  pageId: string;
}

export class GuestUpdateNoteDto extends GuestNoteIdDto {
  @IsOptional()
  @IsString()
  @MaxLength(NOTE_MAX_LENGTH)
  text?: string;

  @IsOptional()
  @IsIn(NOTE_COLORS)
  color?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotePositionDto)
  position?: NotePositionDto | null;
}
