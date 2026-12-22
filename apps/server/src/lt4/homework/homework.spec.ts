import { isValidDay, normalizeHomeworkSettings, reminderDue } from './homework-rules';

describe('Hausaufgaben-Regeln', () => {
  const settings = normalizeHomeworkSettings({});

  it('erinnert am Vortag ab der eingestellten Stunde', () => {
    expect(reminderDue(settings, '2026-12-24', { day: '2026-12-23', hour: 14 })).toBe(false);
    expect(reminderDue(settings, '2026-12-24', { day: '2026-12-23', hour: 15 })).toBe(true);
    expect(reminderDue(settings, '2026-12-24', { day: '2026-12-22', hour: 20 })).toBe(false);
  });

  it('erinnert nicht mehr am Tag selbst, danach oder wenn ausgeschaltet', () => {
    expect(reminderDue(settings, '2026-12-24', { day: '2026-12-24', hour: 15 })).toBe(false);
    expect(reminderDue(settings, '2026-12-24', { day: '2026-12-25', hour: 15 })).toBe(false);
    expect(reminderDue({ ...settings, remind: false }, '2026-12-24', { day: '2026-12-23', hour: 15 })).toBe(false);
  });

  it('holt verpasste Erinnerungen nach, auch über den Jahreswechsel', () => {
    const three = { ...settings, remindDays: 3 };
    expect(reminderDue(three, '2027-01-02', { day: '2026-12-30', hour: 10 })).toBe(false);
    expect(reminderDue(three, '2027-01-02', { day: '2026-12-30', hour: 16 })).toBe(true);
    expect(reminderDue(three, '2027-01-02', { day: '2026-12-31', hour: 1 })).toBe(true);
  });

  it('ersetzt ungültige Einstellungen durch Standardwerte', () => {
    expect(normalizeHomeworkSettings({ remindDays: 9, remindHour: '7', remind: false })).toEqual({
      notifyNew: true,
      remind: false,
      remindDays: 1,
      remindHour: 15,
    });
    expect(normalizeHomeworkSettings(null)).toEqual(settings);
  });

  it('erkennt ungültige Tage', () => {
    expect(isValidDay('2026-02-28')).toBe(true);
    expect(isValidDay('2026-02-30')).toBe(false);
    expect(isValidDay('2026-13-01')).toBe(false);
  });
});
