// Local acceptance of the static preview. No cloud credentials, R2 proxy or public listener.
import { createServer, type RequestListener } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { brotliCompressSync, constants } from "node:zlib";
import { extname, resolve, sep } from "node:path";
const root = resolve(import.meta.dirname, "../web/dist");
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".json": "application/json"
};
export const servePreview: RequestListener = (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405).end(); return; }
  try {
    const name = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
    const target = resolve(root, "." + name + (name.endsWith("/") ? "index.html" : ""));
    if (!target.startsWith(root + sep) || !statSync(target, { throwIfNoEntry: false })?.isFile()) { res.writeHead(404).end(); return; }
    const ext = extname(target);
    const headers: Record<string, string> = {
      "Content-Type": types[ext] ?? "application/octet-stream",
      "Cache-Control": name.startsWith("/play/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff", "Vary": "Accept-Encoding"
    };
    let body = readFileSync(target);
    if (name === "/" || name === "/index.html") body = Buffer.from(body.toString().replace("<html ", "<html data-offline "));
    if (req.headers["accept-encoding"]?.includes("br") && /\.(html|js|css|svg|json)$/.test(target)) {
      body = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });
      headers["Content-Encoding"] = "br";
    }
    res.writeHead(200, { ...headers, "Content-Length": body.length });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch { res.writeHead(400).end(); }
};

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  if (!existsSync(resolve(root, "play/index.html"))) throw new Error("Run npm run preview:build first.");
  const port = Number(process.env.PORT ?? 4180), host = "127.0.0.1";
  createServer(servePreview).listen(port, host, () => console.log(`http://${host}:${port}/play/ (pid ${process.pid})`));
}
