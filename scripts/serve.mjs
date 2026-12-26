// Serves the production build the way Netlify does (see netlify.toml): real files first, then
// index.html for every other path. Used by `bun run start`, the browser tests and the Docker image.
import { join, normalize } from "node:path"

const root = process.env.SERVE_DIR ?? join(import.meta.dir, "../build/client")

const server = Bun.serve({
  port: Number(process.env.PORT ?? 4173),
  async fetch(req) {
    const path = normalize(decodeURIComponent(new URL(req.url).pathname))
    const file = Bun.file(join(root, path))
    if (path !== "/" && (await file.exists())) {
      const immutable = path.startsWith("/assets/")
      return new Response(file, {
        headers: { "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache" },
      })
    }
    return new Response(Bun.file(join(root, "index.html")), { headers: { "Cache-Control": "no-cache" } })
  },
})

console.log(`Serving ${root} on http://localhost:${server.port}`)
