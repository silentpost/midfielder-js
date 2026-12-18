import { describe, expect, test } from 'vitest';
import { enhance, type Progress } from '../src/index';
import { attach, file, page, send, useEndpoint } from './helpers';

const endpoint = useEndpoint();
const MB = 1024 * 1024;

const application = () => `
  <form action="${endpoint.url}" method="post" enctype="multipart/form-data">
    <input name="name" value="Ana">
    <input type="file" name="cv">
    <input type="file" name="photos[]" multiple>
    <button>Send</button>
  </form>`;

const errorFor = (name: string) =>
  document.querySelector(`[data-midfielder-error="${name}"]`)?.textContent;

describe('file limits', () => {
  test('a file over 10 MB is refused before anything is sent', async () => {
    const form = page(application());
    enhance(form);
    attach(form, 'cv', [file('cv.pdf', 14 * MB)]);

    const event = await send(form);

    expect(event.type).toBe('midfielder:error');
    expect(event.detail).toMatchObject({ code: 'invalid', status: 0 });
    expect(errorFor('cv')).toBe('cv.pdf is 14 MB; files can be up to 10 MB each');
    expect(document.activeElement).toBe(form.querySelector('[name=cv]'));
    expect(endpoint.received).toHaveLength(0);
  });

  test('says what a file just over the limit weighs', async () => {
    const form = page(application());
    enhance(form);
    attach(form, 'cv', [file('cv.pdf', 10 * MB + 1)]);

    await send(form);

    // Never "cv.pdf is 10 MB; files can be up to 10 MB each".
    expect(errorFor('cv')).toBe('cv.pdf is 10.1 MB; files can be up to 10 MB each');
  });

  test('a file of exactly 10 MB is sent', async () => {
    const form = page(application());
    enhance(form);
    attach(form, 'cv', [file('cv.pdf', 10 * MB)]);

    const event = await send(form);

    expect(event.type).toBe('midfielder:success');
    expect(endpoint.received[0]!.files).toEqual([{ field: 'cv', name: 'cv.pdf', size: 10 * MB }]);
  });

  test('every field with a file that is too big gets its message', async () => {
    const form = page(application());
    enhance(form);
    attach(form, 'cv', [file('cv.pdf', 12 * MB)]);
    attach(form, 'photos[]', [file('a.jpg', 1), file('b.jpg', 11 * MB)]);

    await send(form);

    expect(errorFor('cv')).toContain('cv.pdf is 12 MB');
    expect(errorFor('photos[]')).toContain('b.jpg is 11 MB');
  });

  test('10 files are sent; 11 are refused, counted over all fields', async () => {
    let form = page(application());
    enhance(form);
    const photos = Array.from({ length: 10 }, (_, i) => file(`${i}.jpg`, 1));
    attach(form, 'photos[]', photos);
    expect((await send(form)).type).toBe('midfielder:success');
    expect(endpoint.received[0]!.files).toHaveLength(10);

    form = page(application());
    enhance(form);
    attach(form, 'cv', [file('cv.pdf', 1)]);
    attach(form, 'photos[]', photos);
    await send(form);

    expect(errorFor('photos[]')).toBe('11 files were attached; a form can take up to 10');
    expect(endpoint.received).toHaveLength(1);
  });

  test('a file input left empty is not a file', async () => {
    const form = page(application());
    enhance(form);

    const event = await send(form);

    expect(event.type).toBe('midfielder:success');
    expect(endpoint.preflights).toBe(0);
  });
});

describe('upload progress', () => {
  test('is reported as an event and on the form while files upload', async () => {
    const form = page(application());
    enhance(form);
    attach(form, 'cv', [file('cv.pdf', 5 * MB)]);
    const seen: Progress[] = [];
    let onForm: string | null = null;
    form.addEventListener('midfielder:progress', (event) => {
      seen.push(event.detail);
      onForm = form.style.getPropertyValue('--midfielder-progress');
    });

    await send(form);

    expect(seen.length).toBeGreaterThan(0);
    const last = seen[seen.length - 1]!;
    expect(last.percent).toBe(100);
    expect(last.loaded).toBe(last.total);
    expect(last.total).toBeGreaterThan(5 * MB);
    expect(onForm).toBe('100%');
    expect(form.style.getPropertyValue('--midfielder-progress')).toBe('');
  });

  test("fills the page's own progress element, shown only while sending", async () => {
    const form = page(application());
    form.insertAdjacentHTML(
      'beforeend',
      '<progress data-midfielder-progress max="100" value="0" hidden></progress>',
    );
    enhance(form);
    attach(form, 'cv', [file('cv.pdf', MB)]);
    const bar = form.querySelector('progress')!;
    let during: { value: number; hidden: boolean } | undefined;
    form.addEventListener('midfielder:progress', () => {
      during = { value: bar.value, hidden: bar.hidden };
    });

    await send(form);

    expect(during).toEqual({ value: 100, hidden: false });
    expect(bar.hidden).toBe(true);
  });

  test('without files nothing listens for progress, which would cost a preflight', async () => {
    const form = page(application());
    enhance(form);
    let reported = false;
    form.addEventListener('midfielder:progress', () => (reported = true));

    await send(form);

    expect(reported).toBe(false);
    expect(endpoint.preflights).toBe(0);
  });
});
