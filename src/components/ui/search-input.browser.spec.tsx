import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { page, render, setupUser } from '@/tests/utils';

import { SearchInput } from './search-input';

const DELAY = 50;

/** Longer than the debounce: anything it would emit is out by then */
const afterDebounce = () =>
  new Promise((resolve) => setTimeout(resolve, DELAY * 4));

/**
 * Types without a pause between keys: sent one by one from the test, a busy
 * computer can take longer than the debounce between two of them
 */
const typeFast = (input: HTMLInputElement, text: string) => {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )?.set;
  for (let length = 1; length <= text.length; length++) {
    setValue?.call(input, text.slice(0, length));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
};

/** Controlled like the lists: the value comes back from the URL */
const Controlled = (props: {
  initial: string;
  onChange: (value?: string) => void;
}) => {
  const [value, setValue] = useState(props.initial);
  return (
    <>
      <SearchInput
        aria-label="search"
        delay={DELAY}
        value={value}
        onChange={(next) => {
          props.onChange(next);
          setValue(next ?? '');
        }}
      />
      <button type="button" onClick={() => setValue('from outside')}>
        outside
      </button>
    </>
  );
};

describe('SearchInput', () => {
  it('does not emit on mount (a list would go back to its first page)', async () => {
    const onChange = vi.fn();
    render(<Controlled initial="bears" onChange={onChange} />);
    await expect.element(page.getByLabelText('search')).toHaveValue('bears');
    await afterDebounce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not emit on mount when uncontrolled', async () => {
    const onChange = vi.fn();
    render(
      <SearchInput
        aria-label="search"
        delay={DELAY}
        defaultValue="bears"
        onChange={onChange}
      />
    );
    await afterDebounce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('emits once what is typed, after the delay', async () => {
    const onChange = vi.fn();
    render(<Controlled initial="" onChange={onChange} />);
    const input = page.getByLabelText('search');
    await expect.element(input).toBeVisible();
    typeFast(input.element() as HTMLInputElement, 'abc');
    await expect.element(input).toHaveValue('abc');
    await expect.poll(() => onChange.mock.calls.length).toBe(1);
    await afterDebounce();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('abc');
  });

  it('emits when cleared with Escape', async () => {
    const user = setupUser();
    const onChange = vi.fn();
    render(<Controlled initial="bears" onChange={onChange} />);
    await user.click(page.getByLabelText('search'));
    await user.keyboard('{Escape}');
    await expect.poll(() => onChange.mock.calls.length).toBe(1);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('does not echo a value that comes from outside', async () => {
    const user = setupUser();
    const onChange = vi.fn();
    render(<Controlled initial="" onChange={onChange} />);
    await user.click(page.getByRole('button', { name: 'outside' }));
    await expect
      .element(page.getByLabelText('search'))
      .toHaveValue('from outside');
    await afterDebounce();
    expect(onChange).not.toHaveBeenCalled();
  });
});
