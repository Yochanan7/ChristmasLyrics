import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";

async function readNodeBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const [k, v] of Object.entries(env)) {
    if (!(k in process.env)) {
      process.env[k] = v;
    }
  }

  return {
    plugins: [
      react(),
      {
        name: "local-netlify-functions-dev",
        configureServer(server) {
          server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
            const urlPath = (req.url || "").split("?")[0];
            const routeMap: Record<string, string> = {
              "/api/songbook": "/netlify/functions/songbook.ts",
              "/api/admin-unlock": "/netlify/functions/admin-unlock.ts",
              "/api/admin-songbook": "/netlify/functions/admin-songbook.ts",
              "/.netlify/functions/songbook": "/netlify/functions/songbook.ts",
              "/.netlify/functions/admin-unlock": "/netlify/functions/admin-unlock.ts",
              "/.netlify/functions/admin-songbook": "/netlify/functions/admin-songbook.ts",
            };

            const fnModulePath = routeMap[urlPath];
            if (!fnModulePath) {
              next();
              return;
            }

            try {
              const mod = await server.ssrLoadModule(fnModulePath);
              const method = (req.method || "GET").toUpperCase();
              const body =
                method === "GET" || method === "HEAD"
                  ? undefined
                  : await readNodeBody(req);

              const headers = new Headers();
              for (const [key, value] of Object.entries(req.headers)) {
                if (typeof value === "string") headers.set(key, value);
                else if (Array.isArray(value)) headers.set(key, value.join(", "));
              }

              const origin = `http://${req.headers.host || "localhost:5173"}`;
              const webReq = new Request(new URL(req.url || "/", origin), {
                method,
                headers,
                body,
              });

              const webRes: Response = await mod.default(webReq);
              res.statusCode = webRes.status;
              webRes.headers.forEach((value, key) => {
                res.setHeader(key, value);
              });
              const text = await webRes.text();
              res.end(text);
            } catch (err) {
              console.error("Local Netlify Function error:", err);
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Local function execution failed" }));
            }
          });
        },
      },
    ],
    base: "/",
    server: {
      host: true,
      port: 5173,
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
    },
  };
});
