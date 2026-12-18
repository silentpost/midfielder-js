/**
 * The live region that a form's messages go into: the page's own
 * `[data-midfielder-status]` element, or one added at the end of the form.
 * It's there from the start, since screen readers only announce changes to
 * a region they know.
 */
export class Status {
  private own: HTMLElement | null;
  private element: HTMLElement;
  private hadRole: boolean;

  constructor(form: HTMLFormElement) {
    this.own = form.querySelector<HTMLElement>('[data-midfielder-status]');
    this.element = this.own ?? document.createElement('div');
    this.hadRole = this.element.hasAttribute('role');

    this.element.classList.add('midfielder-status');
    if (!this.hadRole) this.element.setAttribute('role', 'status');
    if (!this.own) form.append(this.element);
  }

  show(message: string) {
    this.element.textContent = message;
  }

  remove() {
    if (!this.own) return this.element.remove();
    this.show('');
    this.element.classList.remove('midfielder-status');
    if (!this.hadRole) this.element.removeAttribute('role');
  }
}
