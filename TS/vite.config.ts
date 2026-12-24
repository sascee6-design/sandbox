import path from "path";
import type { IncomingMessage, ServerResponse } from "http";
import { fileURLToPath } from "url";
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
  build: {
    target: "es2022",
    minify: "terser",
    terserOptions: { compress: { drop_console: true, drop_debugger: true, pure_funcs: ["globalThis.console.log"] } },
    sourcemap: false,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 1200,
  },
  plugins: [
    react(),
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
