import { describe, expect, it } from 'vitest';
import artNotes from '../../content/art.json';
import { buildMovePrompt, buildRefPrompt, buildScenePrompt } from './prompts';
import type { ArtNotes } from './scenes';

const art: ArtNotes = {
  style: 'STYLE',
  canvas: 'CANVAS',
  dress: 'DRESS',
  exclude: ['gore'],
  noText: 'text',
  characters: { king: 'KING', queen: 'QUEEN' },
  refs: {
    style: { kind: 'style', name: 'Style plate', prompt: 'PLATE' },
    king: { kind: 'character', name: 'the King', prompt: 'SHEET' },
    court: { kind: 'place', name: 'the court', prompt: 'HALL' },
  },
};

describe('buildScenePrompt', () => {
  it('lists the sheets to attach, keeps text only for characters without a sheet, and ends with exclusions', () => {
    const prompt = buildScenePrompt(art, { characters: ['king', 'queen'], places: ['court'], prompt: 'A feast', avoid: ['bones'] });
    const blocks = prompt.split('\n\n');
    expect(blocks[0]).toMatch(/^Attach these images/);
    expect(blocks[0]).toContain('Image 1: style.webp');
    expect(blocks[0]).toContain('Image 2: king.webp, character sheet for the King');
    expect(blocks[0]).toContain('Image 3: court.webp, place reference for the court');
    expect(blocks.slice(1)).toEqual(['STYLE', 'CANVAS', 'QUEEN', 'Scene: A feast', 'DRESS', 'Do not include: gore, text, bones.']);
    expect(prompt).not.toContain('KING');
  });
});

describe('buildRefPrompt', () => {
  it('makes the style plate without attachments, and sheets that attach it and allow only the name label', () => {
    expect(buildRefPrompt(art, 'style')).toBe('STYLE\n\nPLATE\n\nDRESS\n\nDo not include: gore, text.');
    const sheet = buildRefPrompt(art, 'king');
    expect(sheet).toContain('Image 1: style.webp');
    expect(sheet).toContain('SHEET\n\nThe character: KING');
    expect(sheet).toMatch(/any lettering except the name at the top\.$/);
  });

  it('has a prompt for every reference in content/art.json, and every character reference names a character', () => {
    const real = artNotes as ArtNotes;
    for (const [id, ref] of Object.entries(real.refs)) {
      expect(['style', 'character', 'place']).toContain(ref.kind);
      if (ref.kind === 'character') expect(real.characters[id]).toBeTruthy();
      expect(buildRefPrompt(real, id).length).toBeGreaterThan(100);
    }
  });
});

describe('buildMovePrompt', () => {
  it('asks for one change with everything else kept, or one removal; nothing for code motion', () => {
    expect(buildMovePrompt({ how: 'code', what: 'flame' })).toBeUndefined();
    expect(buildMovePrompt({ how: 'patch', what: 'eyes', change: 'his eyes are open.' })).toMatch(/^Edit the attached painting\. Change only: his eyes are open\. Preserve everything else exactly/);
    expect(buildMovePrompt({ how: 'layer', what: 'sway', change: 'the hanging figure' })).toMatch(/^Edit the attached painting\. Remove the hanging figure and paint what would be behind it/);
  });
});
