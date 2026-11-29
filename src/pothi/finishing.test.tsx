import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Scene } from '../content';
import { ScrollText } from './ScrollText';
import { interludeAfter, interludeBefore, Words, type Tale } from './Sheet';
import { initialLength } from './text';

const scene = (start: number) => ({ key: `t/s${start}`, start }) as Scene;
const tale: Tale = {
  title: 'कथा',
  paragraphs: ['शीशम की डाल।', 'बेताल ने पूछा?', 'राजा ने कहा।', 'वह चल पड़ा।'],
  marks: [[], [], [], []],
  scenes: [scene(0), scene(3)],
  review: false,
  next: { to: '/kathaen', label: 'आगे' },
  answer: 2,
};

describe('the first letter', () => {
  it('takes a whole akshara, matras and conjuncts included, and only a letter', () => {
    expect(initialLength('शीशम')).toBe(2);
    expect(initialLength('क्षमा')).toBe(3);
    expect(initialLength('"राजा')).toBe(0);
  });

  it('is drawn apart without changing the text', () => {
    const { container } = render(<p><Words text="बहुत पुरानी" initial /></p>);
    expect(container.querySelector('.pothi-initial')?.textContent).toBe('ब');
    expect(container.textContent).toBe('बहुत पुरानी');
  });
});

describe('interludes', () => {
  it('puts the pause before the answer and an ornament before each later scene', () => {
    expect(tale.paragraphs.map((_, i) => interludeBefore(tale, i))).toEqual([null, null, 'pause', 'ornament']);
  });

  it('closes a leaf only when the leaf ends the paragraph before one', () => {
    const whole = { paragraph: 1, start: 0, end: tale.paragraphs[1].length, text: tale.paragraphs[1] };
    expect(interludeAfter(tale, [whole])).toBe('pause');
    expect(interludeAfter(tale, [{ ...whole, end: 3, text: 'बेत' }])).toBeNull();
  });

  it('shows the pause line, the ornaments and the first letter in the flowing text', () => {
    const { container, getByText } = render(
      <MemoryRouter>
        <ScrollText tale={tale} />
      </MemoryRouter>,
    );
    expect(getByText('रुकिए, आप क्या कहेंगे?')).toBeInTheDocument();
    // one before the later scene, one in the pause, one at the end
    expect(container.querySelectorAll('.pothi-ornament')).toHaveLength(3);
    expect(container.querySelector('.pothi-initial')?.textContent).toBe('शी');
  });
});
