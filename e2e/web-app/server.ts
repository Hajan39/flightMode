/// <reference types="node" />
import { readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, resolve } from "node:path";

export const BASE = "/flightMode/app/";
const ROOT = resolve(process.cwd(), "docs/app");
const VERSION = /const VERSION = "[^"]+"/;

const TYPES: Record<string, string> = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json",
};

/**
 * Serves docs/app like GitHub Pages does: exact files and `<name>.html` only,
 * everything else is a 404 (deep routes work through the service worker).
 */
export class PagesServer {
  /** Files of the pretended newer build. */
  private readonly newer = new Set<string>();
  private readonly server: Server;

  constructor() {
    this.server = createServer((request, response) => {
      const url = new URL(request.url ?? "/", "http://localhost");
      const body = this.read(decodeURIComponent(url.pathname));
      if (!body) {
        response.writeHead(404, { "content-type": "text/html" });
        response.end("404");
        return;
      }
      response.writeHead(200, { "content-type": body.type });
      response.end(body.data);
    });
  }

  private read(pathname: string) {
    if (!pathname.startsWith(BASE)) {
      return null;
    }
    const path = pathname.slice(BASE.length) || "index.html";
    const file = [path, `${path}.html`].find((name) => {
      try {
        return statSync(join(ROOT, name)).isFile();
      } catch {
        return false;
      }
    });
    if (!file) {
      return null;
    }
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    const data = readFileSync(join(ROOT, file));
    if (file === "sw.js" && this.newer.has(file)) {
      const next = data.toString().replace(VERSION, 'const VERSION = "next"');
      return { data: Buffer.from(next), type };
    }
    if (file === "index.html" && this.newer.has(file)) {
      const next = data.toString().replace("<body", '<body data-build="next"');
      return { data: Buffer.from(next), type };
    }
    return { data, type };
  }

  /** From now on a newer build is served (service worker + home page). */
  publishNewVersion() {
    this.newer.add("sw.js").add("index.html");
  }

  async start(): Promise<string> {
    await new Promise<void>((done) => {
      this.server.listen(0, "127.0.0.1", done);
    });
    const { port } = this.server.address() as AddressInfo;
    // Service workers need a secure origin; "localhost" counts as one.
    return `http://localhost:${port}${BASE}`;
  }

  /** The phone loses its connection: nothing answers any more. */
  async stop() {
    if (!this.server.listening) {
      return;
    }
    this.server.closeAllConnections();
    await new Promise((done) => {
      this.server.close(done);
    });
  }
}
