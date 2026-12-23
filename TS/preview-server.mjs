import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("./dist/index.html", import.meta.url));
const portFlag = process.argv.indexOf("--port");
const port = Number(process.env.PORT ?? (portFlag < 0 ? 3000 : process.argv[portFlag + 1]));
const server = createServer((request, response) => {
  if (request.url === "/api/health") {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end("{\"ok\":true,\"game\":\"Tenebra\"}");
    return;
  }
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": page.byteLength,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(request.method === "HEAD" ? undefined : page);
});
server.listen(port, "0.0.0.0");
process.on("SIGINT", () => server.close(() => process.exit(0)));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
