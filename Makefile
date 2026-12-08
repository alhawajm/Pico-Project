MANIFEST ?= docs/templates/wathiqa-manifest-template.csv

.PHONY: dev verify typecheck lint test test.e2e test.load brand.check build demo.rehearse acceptance.capture import.rehearse museum.check museum.rehearse env.check db.generate db.migrate db.migrate.dev db.push db.seed infra.up infra.down

dev:
	pnpm dev

verify:
	pnpm verify

typecheck:
	pnpm typecheck

lint:
	pnpm lint

test:
	pnpm test

test.e2e:
	pnpm test:e2e

test.load:
	pnpm test:load

brand.check:
	pnpm brand:check

build:
	pnpm build

demo.rehearse:
	pnpm demo:rehearse

acceptance.capture:
	pnpm acceptance:capture

import.rehearse:
	pnpm import:rehearse -- --manifest $(MANIFEST)

museum.check:
	pnpm museum:check

museum.rehearse:
	pnpm museum:rehearse

env.check:
	pnpm env:check

db.generate:
	pnpm db:generate

db.migrate:
	pnpm db:migrate

db.migrate.dev:
	pnpm db:migrate:dev

db.push:
	pnpm db:push

db.seed:
	pnpm db:seed

infra.up:
	docker compose up -d

infra.down:
	docker compose down
