import { describe, expect, it } from 'vitest';
import { defaultSave, parseSave } from '../../src/storage/storage';

describe('save data', () => {
  it('round-trips', () => {
    const save = defaultSave();
    save.bestScore = 1234;
    save.settings.control = 'touch';
    save.settings.sensitivity = 1.4;
    expect(parseSave(JSON.stringify(save))).toEqual(save);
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
