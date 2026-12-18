import { property } from './form';

// Upload progress on the page: a custom property on the form for the
// page's own styles, and the page's `<progress data-midfielder-progress>`.

const bar = (form: HTMLFormElement) =>
  form.querySelector<HTMLProgressElement>('progress[data-midfielder-progress]');

export function showProgress(form: HTMLFormElement, percent: number) {
  property(form, 'style').setProperty('--midfielder-progress', `${percent}%`);
  const element = bar(form);
  if (!element) return;
  element.hidden = false;
  element.value = (percent / 100) * element.max;
}

export function hideProgress(form: HTMLFormElement) {
  property(form, 'style').removeProperty('--midfielder-progress');
  const element = bar(form);
  if (element) element.hidden = true;
}
