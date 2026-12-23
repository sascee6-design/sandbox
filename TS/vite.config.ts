import path from "path";
import type { IncomingMessage, ServerResponse } from "http";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function healthHandler(_request: IncomingMessage, response: ServerResponse): void {
  response.statusCode = 200;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end("{\"ok\":true,\"game\":\"Tenebra\"}");
}

export default defineConfig({
  esbuild: { drop: ["console", "debugger"], legalComments: "none" },
  build: {
    target: "es2022",
    minify: "esbuild",
    cssMinify: "esbuild",
    sourcemap: false,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 1200,
  },
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile(),
    {
      name: "tenebra-preview-health",
      configureServer(server) {
        server.middlewares.use("/api/health", healthHandler);
      },
      configurePreviewServer(server) {
        server.middlewares.use("/api/health", healthHandler);
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
