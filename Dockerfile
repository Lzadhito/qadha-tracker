FROM oven/bun:1.4.5-alpine AS bun

# Vite runs on Node; Bun installs the packages and runs the scripts.
FROM node:22-alpine AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM bun
WORKDIR /app
COPY scripts/serve.mjs scripts/
COPY --from=build /app/build/client build/client
ENV PORT=3000
EXPOSE 3000
CMD ["bun", "scripts/serve.mjs"]
