// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export const GUEST_NAME_MAX = 40;
export const GUEST_LABEL_MAX = 60;
export const MIN_GUEST_PASSWORD_LENGTH = 6;
export const GUEST_COMMENT_MAX = 4000;
export const GUEST_SELECTION_MAX = 250;

export class GuestWriteShareDto {
  @IsUUID()
  shareId: string;
}

export class GuestWriteUpdateDto extends GuestWriteShareDto {
  @IsBoolean()
  enabled: boolean;
}

export class GuestPasswordAddDto extends GuestWriteShareDto {
  @IsOptional()
  @IsString()
  @MaxLength(GUEST_LABEL_MAX)
  label?: string;

  // bcrypt wertet nur die ersten 72 Bytes aus
  @IsString()
  @MinLength(MIN_GUEST_PASSWORD_LENGTH)
  @MaxLength(72)
  password: string;
}

export class GuestPasswordDeleteDto extends GuestWriteShareDto {
  @IsUUID()
  passwordId: string;

  /** auch alles löschen, was mit diesem Passwort geschrieben wurde */
  @IsOptional()
  @IsBoolean()
  deleteContent?: boolean;
}

/** Seiten-ID oder Kurz-ID, wie bei den übrigen öffentlichen Endpunkten */
export class GuestPageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  pageId: string;
}

export class GuestUnlockDto extends GuestPageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(GUEST_NAME_MAX)
  name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password: string;
}

export class GuestCommentCreateDto extends GuestPageDto {
  @IsString()
  @MaxLength(GUEST_COMMENT_MAX)
  text: string;

  @IsOptional()
  @IsUUID()
  parentCommentId?: string;

  /** Zitierte Stelle der Seite (nur als Text) */
  @IsOptional()
  @IsString()
  @MaxLength(GUEST_SELECTION_MAX)
  selection?: string;
}

export class GuestCommentIdDto extends GuestPageDto {
  @IsUUID()
  commentId: string;
}

export class GuestCommentUpdateDto extends GuestCommentIdDto {
  @IsString()
  @MaxLength(GUEST_COMMENT_MAX)
  text: string;
}
