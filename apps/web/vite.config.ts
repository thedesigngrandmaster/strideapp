import { fileURLToPath, URL } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const MAX_PROXY_BYTES = 30 * 1024 * 1024;

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "0.0.0.0" || host === "::1" || host === "[::1]") return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
  const private172 = host.match(/^172\.(\d+)\./);
  if (private172 && Number(private172[1]) >= 16 && Number(private172[1]) <= 31) return true;
  return /^169\.254\./.test(host);
}

function sourceFetchProxy(): Plugin {
  return {
    name: "stride-source-fetch",
    configureServer(server) {
      server.middlewares.use("/api/fetch-url", (req, res) => {
        void (async () => {
          if (req.method !== "GET") {
            res.statusCode = 405;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Method not allowed" }));
            return;
          }

          const requestUrl = new URL(req.url || "/", "http://localhost");
          const raw = requestUrl.searchParams.get("url");
          let target: URL;
          try {
            if (!raw) throw new Error("Missing url");
            target = new URL(raw);
          } catch {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Invalid url" }));
            return;
          }

          if (target.protocol !== "https:" && target.protocol !== "http:") {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Only http and https links are supported" }));
            return;
          }
          if (isPrivateHost(target.hostname)) {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Private network links are not allowed" }));
            return;
          }

          try {
            const response = await fetch(target, {
              redirect: "follow",
              headers: {
                Accept: "*/*",
                "User-Agent": "StrideApp/0.1 (dev)",
              },
            });
            if (!response.ok) {
              res.statusCode = response.status;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: `The source returned ${response.status}` }));
              return;
            }
            const buffer = Buffer.from(await response.arrayBuffer());
            if (buffer.byteLength > MAX_PROXY_BYTES) {
              res.statusCode = 413;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "That file is larger than 30 MB" }));
              return;
            }
            res.statusCode = 200;
            res.setHeader(
              "Content-Type",
              response.headers.get("content-type") || "application/octet-stream",
            );
            res.setHeader("Cache-Control", "no-store");
            const disposition = response.headers.get("content-disposition");
            if (disposition) res.setHeader("Content-Disposition", disposition);
            res.end(buffer);
          } catch (error) {
            res.statusCode = 502;
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                error: error instanceof Error ? error.message : "Could not fetch that link",
              }),
            );
          }
        })();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), sourceFetchProxy()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 3000,
  },
  preview: {
    host: true,
    port: 3000,
  },
  build: {
    outDir: "dist",
    target: "es2022",
  },
});
