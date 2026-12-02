import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { findGlosses } from '../content/glossary';
import { parseMarks } from '../content/marks';
import { Words } from './Sheet';

const { text, marks } = parseMarks('वह {k|कोतवाल} के पास गया। कोतवाल चुप रहा।');
const glosses = findGlosses([text], { कोतवाल: 'नगर का पुलिस-प्रधान' })[0];
const show = (extra = <p>बाहर</p>) =>
  render(
    <div>
      <p>
        <Words text={text} marks={marks} glosses={glosses} />
      </p>
      {extra}
    </div>,
  );

describe('hard words in the text', () => {
  it('marks only the first occurrence and keeps the highlight and the text', () => {
    const { container } = show();
    const words = container.querySelectorAll('.pothi-gloss-word');
    expect(words).toHaveLength(1);
    expect(words[0].textContent).toBe('कोतवाल');
    expect(words[0].closest('.pothi-mark--k')).not.toBeNull();
    expect(container.querySelector('p')?.textContent?.replace('नगर का पुलिस-प्रधान', '')).toBe(text);
  });

  it('is keyboard focusable and described by its note', () => {
    show();
    const word = screen.getByRole('button', { name: 'कोतवाल' });
    expect(word.tabIndex).toBe(0);
    const note = document.getElementById(word.getAttribute('aria-describedby') ?? '');
    expect(note?.textContent).toContain('नगर का पुलिस-प्रधान');
    expect(note?.getAttribute('role')).toBe('tooltip');
  });

  it('opens a note with a close button on tap, and closes it with the button', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'कोतवाल' }));
    const note = screen.getByRole('dialog');
    expect(note.textContent).toContain('नगर का पुलिस-प्रधान');
    fireEvent.click(screen.getByRole('button', { name: 'बंद करें' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes when the reader taps outside, or presses Escape', () => {
    show();
    const word = screen.getByRole('button', { name: 'कोतवाल' });
    fireEvent.click(word);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.pointerDown(screen.getByText('बाहर'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(word, { key: 'Enter' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the tooltip on mouse hover and hides it on leave', () => {
    const { container } = show();
    const glossEl = container.querySelector('.pothi-gloss') as HTMLElement;
    fireEvent.pointerEnter(glossEl, { pointerType: 'mouse' });
    expect(container.querySelector('.pothi-gloss-note')?.hasAttribute('data-show')).toBe(true);
    fireEvent.pointerLeave(glossEl);
    expect(container.querySelector('.pothi-gloss-note')?.hasAttribute('data-show')).toBe(false);
  });

  it('renders no glosses when none are given', () => {
    const { container } = render(<p><Words text={text} marks={marks} /></p>);
    expect(container.querySelector('.pothi-gloss')).toBeNull();
  });
});
