import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { loadEnv } from "vite";
import submitApplication from "../../classfy-creators/api/creator-application.mjs";

const env = loadEnv("staging", "staging", "VITE_");
process.env.CLASSFY_STAGING_URL = env.VITE_SUPABASE_URL;
process.env.CLASSFY_STAGING_PUBLIC_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY;
const types = { html: "text/html; charset=utf-8", js: "text/javascript", jpg: "image/jpeg", mp4: "video/mp4", png: "image/png", webp: "image/webp", json: "application/json" };
createServer(async (req, res) => {
  if (req.url === "/api/creator-application") {
    if (req.headers.origin !== "http://127.0.0.1:3219") return res.writeHead(403).end();
    try {
      let body = "";
      for await (const chunk of req.setEncoding("utf8")) {
        body += chunk;
        if (body.length > 16000) return res.writeHead(413).end();
      }
      req.body = JSON.parse(body);
    } catch {
      return res.writeHead(400).end();
    }
    return submitApplication(req, res);
  }
  const file = req.url === "/" ? "index.html" : req.url.slice(1);
  if (!/^[a-zA-Z0-9_-]+\.(html|js|jpg|mp4|png|webp|json)$/.test(file)) return res.writeHead(404).end();
  try {
    const path = "../classfy-creators/" + file;
    if (file.endsWith(".mp4")) {
      const { size } = await stat(path);
      const range = req.headers.range;
      const match = range?.match(/^bytes=(\d*)-(\d*)$/);
      const suffix = match && !match[1];
      const start = suffix ? Math.max(0, size - Number(match[2])) : Number(match?.[1] || 0);
      const end = Math.min(size - 1, Number((!suffix && match?.[2]) || size - 1));
      if ((range && (!match || (!match[1] && !match[2]))) || start > end) {
        return res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
      }
      res.writeHead(range ? 206 : 200, {
        "Content-Type": types.mp4,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        ...(range && { "Content-Range": "bytes " + start + "-" + end + "/" + size }),
      });
      if (req.method === "HEAD") return res.end();
      const stream = createReadStream(path, { start, end });
      res.on("close", () => stream.destroy());
      stream.on("error", () => res.destroy()).pipe(res);
      return;
    }
    const content = await readFile(path);
    res.writeHead(200, {
      "Content-Type": types[file.split(".").pop()],
      "Content-Security-Policy": "default-src 'self' data: blob: 'unsafe-inline'; connect-src 'self'; form-action 'self'",
    }).end(content);
  } catch {
    res.writeHead(404).end();
  }
}).listen(3219, "127.0.0.1");
