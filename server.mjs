import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
const types = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".html": "text/html",
  ".webp": "image/webp",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};
const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const file = path === "/" ? "/index.html" : path;
  try {
    if (!/^\/(src\/(positions\/)?)?[\w.-]+$/.test(file) || !types[extname(file)])
      throw Error();
    const body = await readFile(new URL("./public" + file, import.meta.url));
    res
      .writeHead(200, {
        "Content-Type": types[extname(file)],
        "Cache-Control": "no-cache",
      })
      .end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, "127.0.0.1", () =>
  console.log("MoveWell at http://127.0.0.1:" + port),
);
