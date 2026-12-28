import { describe, expect, it } from 'vitest';
import { NO_HABITS } from '../../src/adapt/habits';
import { defaultSave, parseSave } from '../../src/storage/storage';

describe('save data', () => {
  it('round-trips', () => {
    const save = defaultSave();
    save.bestScore = 1234;
    save.settings.control = 'touch';
    save.settings.sensitivity = 1.4;
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });

  it('keeps records from stage 1 and rejects damaged habits', () => {
    const old = parseSave('{"version":1,"bestScore":500,"settings":{}}');
    expect(old.bestScore).toBe(500);
    expect(old.habits).toEqual(NO_HABITS);
    const bad = parseSave('{"version":1,"habits":{"right":7,"wide":0.8,"samples":-3}}');
    expect(bad.habits).toEqual({ ...NO_HABITS, wide: 0.8 });
  });

  it('survives missing, broken and unknown data', () => {
    expect(parseSave(null)).toEqual(defaultSave());
    expect(parseSave('{oops')).toEqual(defaultSave());
    expect(parseSave('{"version":99,"bestScore":5}')).toEqual(defaultSave());
    const odd = parseSave('{"version":1,"bestScore":"x","settings":{"sensitivity":99,"invert":"yes"}}');
    expect(odd.bestScore).toBe(0);
    expect(odd.settings.sensitivity).toBe(2);
    expect(odd.settings.invert).toBe(false);
  });
});
