import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { storyPage } from '../../scripts/story-pages';
import { collection, stories } from '../content';
import { SHARE_TARGETS, storyShare } from './share';

describe('share messages', () => {
  it('invites the reader to answer the riddle, names the tale and links to it', () => {
    const tale = stories.find((story) => story.number === 1)!;
    const item = storyShare(tale, 'बेताल पच्चीसी');
    expect(item.text).toContain(`«${tale.title}»`);
    expect(item.text).toContain('आपका जवाब क्या होगा?');
    expect(item.url).toBe(`${window.location.origin}/kathaen/${tale.slug}`);
    const whatsapp = SHARE_TARGETS.find((t) => t.id === 'whatsapp')!.href(item);
    expect(decodeURIComponent(whatsapp.split('text=')[1])).toBe(`${item.text}\n${item.url}`);
  });
});

describe('sharing from the contents', () => {
  it('opens the sheet from a card and from the heading', () => {
    render(
      <MemoryRouter initialEntries={['/kathaen']}>
        <App collection={collection} stories={stories} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: `«${stories[1].title}» साझा करें` }));
    const sheet = screen.getByRole('dialog', { name: 'साझा करें' });
    expect(within(sheet).getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', expect.stringContaining('wa.me'));
    expect(within(sheet).getByRole('button', { name: 'लिंक कॉपी करें' })).toBeInTheDocument();
    fireEvent.keyDown(sheet, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'पोथी साझा करें' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('आप कितनी सुलझा पाएँगे?');
  });
});

describe('story pages for link previews', () => {
  const html = readFileSync('index.html', 'utf8');
  it("carries the story's title, summary, address and picture", () => {
    const page = storyPage(html, { slug: 'x', title: 'शीर्षक "क"', summary: 'सार' }, 'बेताल पच्चीसी', '/og/x.jpg');
    expect(page).toContain('<title>शीर्षक &quot;क&quot; · बेताल पच्चीसी</title>');
    expect(page).toContain('property="og:url" content="https://betall-pacchisi.gather-family.workers.dev/kathaen/x"');
    expect(page).toContain('property="og:image" content="https://betall-pacchisi.gather-family.workers.dev/og/x.jpg"');
    expect(page).toMatch(/name="description"\s+content="सार"/);
    expect(page).toContain('<script type="module" src="/src/main.tsx"></script>'); // still the app
  });
});
