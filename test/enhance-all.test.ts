import { beforeEach, expect, test, vi } from 'vitest';
import { enhance, enhanceAll } from '../src/index';

const enhanced = (selector: string) =>
  document.querySelector(`${selector} .midfielder-status`) !== null;

beforeEach(() => {
  document.body.innerHTML = `
    <form id="ours" action="https://midfielder.app/f/k3x9p2qa" method="post"></form>
    <form id="marked" data-midfielder action="http://localhost:4000/f/k3x9p2qa" method="post"></form>
    <form id="opted-out" data-midfielder="false" action="https://midfielder.app/f/k3x9p2qa"></form>
    <form id="other-page" action="https://midfielder.app/users/log-in" method="post"></form>
    <form id="other-site" action="https://example.com/f/k3x9p2qa" method="post"></form>
    <form id="relative" action="/f/search"></form>
    <form id="broken" action="https://"></form>
    <form id="none"></form>`;
});

test('enhances forms that post to Midfielder, or are marked', () => {
  const handles = enhanceAll();

  expect(handles.map(({ form }) => form.id)).toEqual(['ours', 'marked']);
  expect(enhanced('#ours')).toBe(true);
  expect(enhanced('#marked')).toBe(true);
  for (const id of ['opted-out', 'other-page', 'other-site', 'relative', 'broken', 'none'])
    expect(enhanced(`#${id}`), id).toBe(false);
});

test('looks only inside the element it is given', () => {
  document.body.insertAdjacentHTML(
    'beforeend',
    '<section><form id="inner" action="https://midfielder.app/f/aaaabbbb"></form></section>',
  );

  enhanceAll(document.querySelector('section')!);

  expect(enhanced('#inner')).toBe(true);
  expect(enhanced('#ours')).toBe(false);
});

test('the script build enhances the page once it is ready', async () => {
  const ready = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');

  await import('../src/auto');
  expect(enhanced('#ours')).toBe(false);

  ready.mockReturnValue('interactive');
  document.dispatchEvent(new Event('DOMContentLoaded'));
  expect(enhanced('#ours')).toBe(true);
});

test('two copies of the library on a page enhance a form once', async () => {
  vi.resetModules();
  const copy = await import('../src/index');
  expect(copy.enhance).not.toBe(enhance);
  const form = document.querySelector<HTMLFormElement>('#ours')!;

  const handle = enhance(form);

  expect(copy.enhance(form)).toBe(handle);
  handle.destroy();
  expect(copy.enhance(form)).not.toBe(handle);
});

test('enhancing the page again keeps the options of forms that have them', () => {
  const form = document.querySelector<HTMLFormElement>('#ours')!;
  const onSend = vi.fn((event: Event) => event.preventDefault());
  enhance(form, { onSend });

  enhanceAll();
  form.requestSubmit();

  expect(onSend).toHaveBeenCalledTimes(1);
});
