// Recorded sounds. A file plays only if content/sound-assets.json says where it came from and under what licence
// (D-029, D-072). Files are fetched by the engine when a scene first asks for them, so none load while sound is off.
import register from '../../content/sound-assets.json';

export type Layer = 'ambience' | 'music' | 'accent' | 'transition';

export interface SoundAsset {
  layer: Layer;
  /** The cue it answers, as named in content/sound.json. */
  id: string;
  /** File name inside content/sound/. */
  file: string;
  title: string;
  source: string;
  licence: string;
  /** The credit line the licence asks for; empty if none is asked. */
  credit: string;
  /** The day the licence was read, YYYY-MM-DD. */
  checkedOn: string;
}

export const ASSETS = register.assets as SoundAsset[];

const files = import.meta.glob<string>('../../content/sound/*.{m4a,mp3}', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const SOUND_FILES: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]),
);

export function soundUrl(layer: Layer, id: string, assets = ASSETS, urls = SOUND_FILES): string | undefined {
  const asset = assets.find((a) => a.layer === layer && a.id === id);
  return asset && urls[asset.file];
}
