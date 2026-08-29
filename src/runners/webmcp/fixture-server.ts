import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { FixtureServerHandle } from "@/runners/browser/fixture-server";

const fixtureDir = path.dirname(fileURLToPath(import.meta.url));

export function resolveWebMcpCommerceFixturePath(): string {
  return path.resolve(fixtureDir, "../../fixtures/browser/webmcp-commerce.html");
}

/**
 * Serves the deterministic WebMCP commerce fixture over localhost.
 */
export async function startWebMcpFixtureServer(): Promise<FixtureServerHandle> {
  const html = await readFile(resolveWebMcpCommerceFixturePath(), "utf8");

  const server: Server = createServer((req, res) => {
    if (
      req.url === "/" ||
      req.url?.startsWith("/index") ||
      req.url === "/webmcp-commerce.html"
    ) {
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
    throw new Error("WebMCP fixture server failed to bind an ephemeral port.");
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}/`,
    close: async () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      })
  };
}
