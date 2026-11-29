import type { Collection, Story } from '../content';
import { shareUi } from '../i18n/hi';

/** What goes out with a link: a title (for email and the phone's share sheet), a message, and the address. */
export interface ShareItem {
  title: string;
  text: string;
  url: string;
}

const origin = () => (typeof window === 'undefined' ? '' : window.location.origin);

export function collectionShare(collection: Collection): ShareItem {
  return { title: collection.title, text: shareUi.collectionText(collection.title), url: `${origin()}/` };
}

export function storyShare(story: Story, collectionTitle: string): ShareItem {
  const text = story.number
    ? shareUi.taleText(collectionTitle, story.title, story.number, story.summary)
    : shareUi.frameText(collectionTitle, story.title, story.summary);
  return { title: `${story.title} · ${collectionTitle}`, text, url: `${origin()}/kathaen/${story.slug}` };
}

const enc = encodeURIComponent;

/** Apps reached by an ordinary link: no sign-in, no keys. Names as text; no brand marks. */
export const SHARE_TARGETS: { id: string; label: string; href: (item: ShareItem) => string }[] = [
  { id: 'whatsapp', label: 'WhatsApp', href: (s) => `https://wa.me/?text=${enc(`${s.text}\n${s.url}`)}` },
  { id: 'telegram', label: 'Telegram', href: (s) => `https://t.me/share/url?url=${enc(s.url)}&text=${enc(s.text)}` },
  { id: 'facebook', label: 'Facebook', href: (s) => `https://www.facebook.com/sharer/sharer.php?u=${enc(s.url)}` },
  { id: 'x', label: 'X', href: (s) => `https://x.com/intent/post?text=${enc(s.text)}&url=${enc(s.url)}` },
  {
    id: 'email',
    label: shareUi.email,
    href: (s) => `mailto:?subject=${enc(s.title)}&body=${enc(`${s.text}\n\n${s.url}`)}`,
  },
];

export async function copyLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    // older browsers, or no permission: a hidden field and the old copy command
    const field = document.createElement('textarea');
    field.value = url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.append(field);
    field.select();
    const done = document.execCommand?.('copy') ?? false;
    field.remove();
    return done;
  }
}
