// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AllowedInExam, ExamChatGuard } from './exam-chat.guard';
import { assertExamChatOpen } from './exam-gate';

jest.mock('./exam-gate', () => ({ assertExamChatOpen: jest.fn() }));

class Sample {
  send() {}

  @AllowedInExam()
  summary() {}
}

const context = (handler: () => void) =>
  ({
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => ({ user: { user: { id: 'u1' } } }) }),
  }) as unknown as ExecutionContext;

describe('ExamChatGuard', () => {
  const guard = new ExamChatGuard(new Reflector());
  const check = assertExamChatOpen as jest.Mock;

  beforeEach(() => check.mockReset());

  it('blocks unmarked endpoints during an exam', async () => {
    check.mockRejectedValue(new ForbiddenException());
    await expect(guard.canActivate(context(Sample.prototype.send))).rejects.toThrow(ForbiddenException);
    expect(check).toHaveBeenCalledWith('u1');
  });

  it('lets unmarked endpoints through without an exam', async () => {
    check.mockResolvedValue(undefined);
    await expect(guard.canActivate(context(Sample.prototype.send))).resolves.toBe(true);
  });

  it('keeps marked endpoints open', async () => {
    check.mockRejectedValue(new ForbiddenException());
    await expect(guard.canActivate(context(Sample.prototype.summary))).resolves.toBe(true);
    expect(check).not.toHaveBeenCalled();
  });
});
