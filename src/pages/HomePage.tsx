import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '../components/useDocumentTitle';
import type { Collection, Story } from '../content';
import { coverUi } from '../i18n/hi';
import { Cover } from '../pothi/Cover';
import { matches } from '../pothi/hooks';
import { canFullscreen, enterFullscreen } from '../pothi/immersive';
import { Shell } from '../pothi/Shell';
import { readingMinutes } from './readingTime';

export const SMALL_TOUCH = '(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)';

/** What the pothi holds, counted from the content: tales, minutes per tale, and the riddle (unless the hook says it). */
export function insideFacts(stories: Story[], hook?: string[]): string[] {
  const tales = stories.filter((story) => story.kind === 'tale');
  const facts: string[] = [];
  if (tales.length > 0) {
    facts.push(coverUi.insideCount(stories.some((story) => story.kind === 'frame'), tales.length));
    const minutes = tales.map((tale) => readingMinutes(tale.paragraphs));
    facts.push(coverUi.insideMinutes(Math.min(...minutes), Math.max(...minutes)));
  }
  if (!hook?.length) facts.push(coverUi.insideRiddle);
  return facts;
}

/** The opening page: a night scene, the closed pothi in lamplight, the hook. Opening it leads to the tales. */
export function HomePage({ collection, stories }: { collection: Collection; stories: Story[] }) {
  useDocumentTitle(collection.title);
  const navigate = useNavigate();
  const [opening, setOpening] = useState(false);
  const opened = useCallback(() => navigate('/kathaen'), [navigate]);
  const facts = useMemo(() => insideFacts(stories, collection.hook), [stories, collection.hook]);

  const open = () => {
    if (canFullscreen() && matches(SMALL_TOUCH)) void enterFullscreen(true);
    if (matches('(prefers-reduced-motion: reduce)')) opened();
    else setOpening(true);
  };

  useEffect(() => {
    if (!opening) return;
    const timer = window.setTimeout(opened, 1500);
    return () => window.clearTimeout(timer);
  }, [opening, opened]);

  return (
    <Shell>
      <Cover
        title={collection.title}
        subtitle={collection.subtitle}
        hook={collection.hook}
        facts={facts}
        opening={opening}
        onOpen={open}
        onOpened={opened}
      />
    </Shell>
  );
}
