// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { BadRequestException } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { MAX_INVITES, TURN_MINUTES } from './games.service';

/** Entweder in einem Chat oder ohne Chat mit eingeladenen Personen (leer = allein) */
export class TargetDto {
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_INVITES)
  @IsUUID('all', { each: true })
  invite?: string[];
}

export class CreateGameDto extends TargetDto {
  @IsString()
  @MaxLength(30)
  game: string;

  @IsOptional()
  @IsObject()
  options?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(7)
  bots?: number;

  @IsOptional()
  @IsIn(TURN_MINUTES)
  turnMinutes?: number;

  /** Design der eigenen Figuren */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  look?: string;

  /** Zu mehreren an diesem Gerät: Namen aller Personen, die erste ist angemeldet. Leer = Standardname */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  local?: string[];

  /** Design der Computer-Figuren, am gemeinsamen Gerät das der zweiten Person */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  botLook?: string;
}

export class GameIdDto {
  @IsUUID()
  id: string;
}

export class JoinDto extends GameIdDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  look?: string;
}

export class MoveDto extends GameIdDto {
  @IsObject()
  move: Record<string, unknown>;
}

export class SeatDto extends GameIdDto {
  @IsInt()
  @Min(0)
  @Max(7)
  seat: number;
}

export class LookDto extends SeatDto {
  @IsString()
  @MaxLength(20)
  look: string;
}

export class SaveGameDto extends GameIdDto {
  @IsString()
  @MaxLength(60)
  name: string;
}

export class LoadGameDto extends TargetDto {
  @IsUUID()
  id: string;
}

export class SaveListDto {
  @IsString()
  @MaxLength(30)
  game: string;
}

export class ConceptDto extends SaveListDto {
  @IsString()
  @MaxLength(60)
  name: string;

  @IsObject()
  data: Record<string, unknown>;
}

export class StartDto extends GameIdDto {
  /** Spiel auf einer Seite: fehlende Plätze mit Computern füllen */
  @IsOptional()
  @IsBoolean()
  fill?: boolean;
}

/** Spiel-Block auf einer Seite */
export class PageKeyDto {
  @IsString()
  @MaxLength(60)
  pageId: string;

  @Matches(/^[\w-]{6,40}$/)
  blockId: string;
}

export class PageWatchDto extends PageKeyDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsOptional()
  @IsInt()
  seq?: number;
}

export class PageOpenDto extends PageKeyDto {
  /** nur wenn der Block Lesende aussuchen lässt */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  game?: string;

  @IsOptional()
  @IsObject()
  options?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(7)
  bots?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  look?: string;
}

/** Züge sind klein; nur beim Flipper kommen die Tastendrücke einer ganzen Kugel auf einmal, in der Runenwerkstatt die eines ganzen Raums */
export function assertMoveSize(move: Record<string, unknown>) {
  if (JSON.stringify(move).length > (move?.t === 'fight' ? 100_000 : 20_000)) throw new BadRequestException('This move is not allowed');
}
