import { describe, expect, it } from 'vitest';
import palette from '../../content/sound.json';
import { ASSETS, SOUND_FILES, soundUrl, type SoundAsset } from './assets';

describe('sound asset register (D-029, D-072)', () => {
  it('has an entry for every file, and a file for every entry', () => {
    expect([...new Set(ASSETS.map((a) => a.file))].sort()).toEqual(Object.keys(SOUND_FILES).sort());
  });
  it('says what each file answers, where it came from and when its licence was read', () => {
    const cues = new Set<string>();
    for (const asset of ASSETS) {
      expect(Object.keys(palette[asset.layer]), asset.file).toContain(asset.id);
      for (const field of ['title', 'source', 'licence'] as const) expect(asset[field].trim(), asset.file).not.toBe('');
      expect(asset.checkedOn, asset.file).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (/\bBY\b/.test(asset.licence)) expect(asset.credit.trim(), asset.file).not.toBe('');
      cues.add(`${asset.layer}/${asset.id}`);
    }
    expect(cues.size).toBe(ASSETS.length); // one recording per cue
  });
  it('gives a URL only for a registered file', () => {
    const asset = { layer: 'music', id: 'bansuri', file: 'b.m4a' } as SoundAsset;
    expect(soundUrl('music', 'bansuri', [asset], { 'b.m4a': '/b' })).toBe('/b');
    expect(soundUrl('music', 'damru', [asset], { 'b.m4a': '/b' })).toBeUndefined();
    expect(soundUrl('music', 'bansuri', [], { 'b.m4a': '/b' })).toBeUndefined();
  });
});
