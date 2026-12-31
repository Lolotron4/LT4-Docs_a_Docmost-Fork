// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Prüfungsmodus: Chat, Anrufe und Spiele sind für Teilnehmende gesperrt,
// solange ihre Prüfung läuft. Der Wächter steht vor einem ganzen Controller;
// was in der Prüfung erlaubt bleibt, ist ausdrücklich mit @AllowedInExam()
// markiert. Neue Endpunkte sind damit von selbst gesperrt.
import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { assertExamChatOpen } from './exam-gate';

const ALLOWED_IN_EXAM = 'lt4AllowedInExam';

export const AllowedInExam = () => SetMetadata(ALLOWED_IN_EXAM, true);

@Injectable()
export class ExamChatGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.get<boolean>(ALLOWED_IN_EXAM, context.getHandler())) return true;
    await assertExamChatOpen(context.switchToHttp().getRequest()?.user?.user?.id);
    return true;
  }
}
