// Link previews per story. WhatsApp and the like read only the HTML, never run the app, so the build writes
// dist/kathaen/<slug>.html: the same app page with that story's title, description and picture. Cloudflare serves
// /kathaen/<slug> from it (html_handling auto-trailing-slash); everything else still falls back to index.html.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { parseFrontMatter } from '../src/content/frontmatter';

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The site's address, read from index.html's og:url (the one place it is written). */
export function siteOf(html: string): string {
  const site = /property="og:url" content="([^"]+)"/.exec(html)?.[1];
  if (!site) throw new Error('index.html: og:url is missing');
  return site.replace(/\/$/, '');
}

export interface StoryMeta {
  slug: string;
  title: string;
  summary: string;
}

/** index.html with one story's title, description, address and picture. */
export function storyPage(html: string, story: StoryMeta, collectionTitle: string, image: string): string {
  const site = siteOf(html);
  const title = `${story.title} · ${collectionTitle}`;
  const set = (pattern: RegExp, value: string) => {
    if (!pattern.test(html)) throw new Error(`index.html: ${pattern} not found`);
    html = html.replace(pattern, (_, before: string, after: string) => `${before}${escape(value)}${after}`);
  };
  set(/(<title>)[^<]*(<\/title>)/, title);
  set(/(property="og:title" content=")[^"]*(")/, title);
  set(/(name="description"\s+content=")[^"]*(")/, story.summary);
  set(/(property="og:description" content=")[^"]*(")/, story.summary);
  set(/(property="og:url" content=")[^"]*(")/, `${site}/kathaen/${story.slug}`);
  set(/(property="og:image" content=")[^"]*(")/, `${site}${image}`);
  set(/(property="og:image:alt" content=")[^"]*(")/, story.title);
  return html;
}

export function storyPages(root: string): Plugin {
  return {
    name: 'betal-story-pages',
    apply: 'build',
    closeBundle() {
      const dist = join(root, 'dist');
      const html = readFileSync(join(dist, 'index.html'), 'utf8');
      const collection = JSON.parse(readFileSync(join(root, 'content/collection.hi.json'), 'utf8')) as { title: string };
      const dir = join(root, 'content/stories/hi');
      mkdirSync(join(dist, 'kathaen'), { recursive: true });
      for (const file of readdirSync(dir).filter((name: string) => name.endsWith('.md'))) {
        const { data } = parseFrontMatter(readFileSync(join(dir, file), 'utf8'));
        const story = { slug: data.slug, title: data.title, summary: data.summary };
        const image = existsSync(join(root, 'public/og', `${story.slug}.jpg`)) ? `/og/${story.slug}.jpg` : '/og-image.jpg';
        writeFileSync(join(dist, 'kathaen', `${story.slug}.html`), storyPage(html, story, collection.title, image));
      }
    },
  };
}
