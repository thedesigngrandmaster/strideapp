# Build the static PWA first, then compile the Go API.
FROM node:22-alpine AS web
WORKDIR /app/apps/web
COPY apps/web/package.json apps/web/pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
COPY apps/web ./
RUN pnpm build

FROM golang:1.24-alpine AS api
WORKDIR /src
COPY apps/api/go.mod apps/api/go.sum* ./
RUN go mod download
COPY apps/api ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/stride-api ./cmd/stride-api

FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata && adduser -D -H -u 10001 stride
WORKDIR /app
COPY --from=api /out/stride-api /app/stride-api
COPY --from=web /app/apps/web/dist /app/web
RUN mkdir -p /app/data && chown -R stride:stride /app
USER stride
ENV PORT=8080 \
    DATABASE_PATH=/app/data/stride.db \
    WEB_DIST=/app/web \
    COOKIE_SAME_SITE=none \
    COOKIE_SECURE=true
EXPOSE 8080
CMD ["/app/stride-api"]
