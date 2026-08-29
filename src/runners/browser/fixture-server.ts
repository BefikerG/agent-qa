import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const fixtureDir = path.dirname(fileURLToPath(import.meta.url));

export function resolveCommerceCoreFixturePath(): string {
  return path.resolve(fixtureDir, "../../fixtures/browser/commerce-core.html");
}

export interface FixtureServerHandle {
  baseUrl: string;
  close: () => Promise<void>;
}

/**
 * Serves the deterministic commerce fixture over localhost for Playwright.
 */
export async function startCommerceFixtureServer(): Promise<FixtureServerHandle> {
  const html = await readFile(resolveCommerceCoreFixturePath(), "utf8");

  const server: Server = createServer((req, res) => {
    if (req.url === "/" || req.url?.startsWith("/index") || req.url === "/commerce-core.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Fixture server failed to bind an ephemeral port.");
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}/`,
    close: async () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      })
  };
}
