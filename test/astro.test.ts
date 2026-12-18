// @vitest-environment node
import { build } from 'astro';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';

// Builds a small Astro site that imports the component by the package's
// name, so it needs `npm run build` first, like a site that installed it.
const root = fileURLToPath(new URL('./fixtures/astro', import.meta.url));
let outDir: string;
let html: string;

beforeAll(async () => {
  expect(existsSync(new URL('../dist/index.js', import.meta.url)), 'run `npm run build`').toBe(true);
  outDir = await mkdtemp(join(tmpdir(), 'midfielder-astro-'));
  await build({ root, outDir, logLevel: 'error' });
  html = await readFile(join(outDir, 'index.html'), 'utf8');
}, 60_000);

afterAll(() => rm(outDir, { recursive: true, force: true }));

test('renders a form that works without JavaScript, with its options', () => {
  expect(html).toContain('action="https://midfielder.app/f/k3x9p2qa"');
  expect(html).toContain('method="post"');
  expect(html).toContain('enctype="multipart/form-data"');
  expect(html).toContain('class="contact"');
  expect(html).toContain('data-midfielder-success="Got it."');
  expect(html).toContain('data-midfielder-turnstile="site-key"');
  expect(html).not.toContain('data-midfielder-redirect');
  expect(html).toContain('<input name="email">');
});

test('ships one script that enhances the forms, however many there are', async () => {
  expect(html.match(/<form/g)).toHaveLength(2);
  const scripts = html.match(/<script type="module"[^>]*>/g) ?? [];
  expect(scripts).toHaveLength(1);

  const src = /src="([^"]+)"/.exec(scripts[0]!)?.[1];
  const code = src ? await readFile(join(outDir, src), 'utf8') : html;
  expect(code).toContain('midfielder:');
});
