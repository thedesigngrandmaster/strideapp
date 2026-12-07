SHELL := /bin/sh

.PHONY: install web api build build-web build-api test clean n8n-up n8n-down n8n-logs

install:
	cd apps/web && pnpm install
	cd apps/api && go mod download

web:
	cd apps/web && pnpm dev

api:
	cd apps/api && go run ./cmd/stride-api

build: build-web build-api

build-web:
	cd apps/web && pnpm build

build-api:
	cd apps/api && go build -o stride-api ./cmd/stride-api

test:
	cd apps/web && pnpm typecheck
	cd apps/api && go test ./...

n8n-up:
	docker compose --env-file .env.n8n -f docker-compose.n8n.yml up -d

n8n-down:
	docker compose --env-file .env.n8n -f docker-compose.n8n.yml down

n8n-logs:
	docker compose --env-file .env.n8n -f docker-compose.n8n.yml logs -f n8n

clean:
	rm -rf apps/web/.next apps/web/out apps/web/dist apps/api/stride-api
