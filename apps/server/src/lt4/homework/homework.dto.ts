// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { HOMEWORK_COLORS, HOMEWORK_KINDS, HomeworkKind } from './homework-rules';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class HomeworkListDto {
  @Matches(DATE)
  from: string;

  @Matches(DATE)
  to: string;

  /** Mit Rollenrecht "homework": auch Gruppen, in denen man nicht Mitglied ist */
  @IsOptional()
  @IsBoolean()
  allGroups?: boolean;
}

export class HomeworkIdDto {
  @IsUUID()
  id: string;
}

export class HomeworkDoneDto extends HomeworkIdDto {
  @IsBoolean()
  done: boolean;
}

export class HomeworkInputDto {
  @IsIn(HOMEWORK_KINDS)
  kind: HomeworkKind;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  subject?: string | null;

  @IsIn(HOMEWORK_COLORS)
  color: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @Matches(DATE)
  dueDate: string;

  @IsOptional()
  @Matches(TIME)
  dueTime?: string | null;

  /** Gruppe oder Bereich; beides leer = nur für mich */
  @IsOptional()
  @IsUUID()
  groupId?: string | null;

  @IsOptional()
  @IsUUID()
  spaceId?: string | null;

  /** Beim Ändern: weggelassen = behalten, null = lösen */
  @IsOptional()
  @IsUUID()
  pageId?: string | null;

  /** Beteiligte benachrichtigen (neu bzw. verschoben) */
  @IsOptional()
  @IsBoolean()
  notify?: boolean;
}

export class HomeworkUpdateDto extends HomeworkInputDto {
  @IsUUID()
  id: string;
}

export class HomeworkMoveDto extends HomeworkIdDto {
  @Matches(DATE)
  dueDate: string;
}

export class HomeworkSettingsDto {
  @IsOptional()
  @IsBoolean()
  notifyNew?: boolean;

  @IsOptional()
  @IsBoolean()
  remind?: boolean;

  @ValidateIf((o) => o.remindDays !== undefined)
  @IsInt()
  @Min(1)
  @Max(3)
  remindDays?: number;

  @ValidateIf((o) => o.remindHour !== undefined)
  @IsInt()
  @Min(0)
  @Max(23)
  remindHour?: number;
}
