import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { loadEnv } from "vite";
import submitApplication from "../../classfy-creators/api/creator-application.mjs";

const env = loadEnv("staging", "staging", "VITE_");
process.env.CLASSFY_STAGING_URL = env.VITE_SUPABASE_URL;
process.env.CLASSFY_STAGING_PUBLIC_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY;
const types = { html: "text/html; charset=utf-8", js: "text/javascript", png: "image/png", webp: "image/webp", json: "application/json" };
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
  if (!/^[a-zA-Z0-9_-]+\.(html|js|png|webp|json)$/.test(file)) return res.writeHead(404).end();
  try {
    const content = await readFile("../classfy-creators/" + file);
    res.writeHead(200, {
      "Content-Type": types[file.split(".").pop()],
      "Content-Security-Policy": "default-src 'self' data: blob: 'unsafe-inline'; connect-src 'self'; form-action 'self'",
    }).end(content);
  } catch {
    res.writeHead(404).end();
  }
}).listen(3219, "127.0.0.1");
