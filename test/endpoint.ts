// A real HTTP server that answers like Midfielder's /f/:id endpoint,
// including its CORS headers, so the tests send real requests.
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Received {
  headers: IncomingHttpHeaders;
  fields: [string, string][];
  files: { field: string; name: string; size: number }[];
}

export class Endpoint {
  received: Received[] = [];
  preflights = 0;
  private answers: { status: number; body: string }[] = [];
  private server: Server;

  constructor() {
    this.server = createServer(async (request, response) => {
      response.setHeader('access-control-allow-origin', '*');
      response.setHeader('access-control-allow-methods', 'POST, OPTIONS');
      response.setHeader('access-control-allow-headers', 'content-type, accept');

      if (request.method === 'OPTIONS') {
        this.preflights += 1;
        response.writeHead(204).end();
        return;
      }

      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk as Buffer);
      try {
        this.received.push(await parse(request.headers, Buffer.concat(chunks)));
      } catch (error) {
        console.error(error);
        response.writeHead(500).end();
        return;
      }

      const answer = this.answers.shift() ?? { status: 201, body: '{"ok":true}' };
      response.writeHead(answer.status, { 'content-type': 'application/json' }).end(answer.body);
    });
  }

  async start() {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
  }

  async stop() {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  get url() {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/f/k3x9p2qa`;
  }

  /** Queues the next answer; without one, posts are accepted. */
  answer(status: number, body: unknown) {
    this.answers.push({ status, body: typeof body === 'string' ? body : JSON.stringify(body) });
  }

  invalid(errors: Record<string, string>) {
    this.answer(422, { ok: false, error: 'invalid', errors });
  }

  refuse(status: number, error: string) {
    this.answer(status, { ok: false, error });
  }
}

// Its own multipart parser: Node 24's (Response#formData) builds files with
// the global File, which is jsdom's in these tests, and then refuses them.
async function parse(headers: IncomingHttpHeaders, body: Buffer): Promise<Received> {
  const received: Received = { headers, fields: [], files: [] };
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(headers['content-type'] ?? '');
  if (!boundary) return received;

  const delimiter = `--${boundary[1] ?? boundary[2]}`;
  const parts = body.toString('latin1').split(delimiter).slice(1, -1);

  for (const part of parts) {
    const end = part.indexOf('\r\n\r\n');
    const head = part.slice(0, end);
    const content = part.slice(end + 4, -2); // without the CRLF before the next delimiter
    const name = /name="([^"]*)"/.exec(head)![1]!;
    const filename = /filename="([^"]*)"/.exec(head)?.[1];

    if (filename === undefined)
      received.fields.push([name, Buffer.from(content, 'latin1').toString()]);
    // Browsers send a file input left empty as a file without a name, which
    // Midfielder ignores.
    else if (filename) received.files.push({ field: name, name: filename, size: content.length });
  }
  return received;
}
