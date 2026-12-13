# Prisma 7

The server uses Prisma ORM 7.10.1 with PostgreSQL and `@prisma/adapter-pg`.
Set `DATABASE_URL` in `.env` to a PostgreSQL connection string.

Edit `prisma/schema.prisma`, then run:

```bash
npm run prisma:generate
npm run prisma:validate
```

The client is generated into `src/generated/prisma` during `npm install` and
`npm run build`. It uses CommonJS output to match the Nest server build.
Inject `PrismaService` from `PrismaModule` and query with
`prisma.dataset.create({ data: { key, fileName, uploadId } })`.
The service disconnects its database pool when its Nest module is destroyed.

For a new development database, create the initial migration:

```bash
npm run prisma:migrate -- --name init
```

For an existing database, inspect and baseline its schema before applying a
first Prisma 7 migration. The Prisma 8 contract files and migration metadata
are not Prisma 7 migration history. This code migration does not modify the
database. The Dataset table and its timestamp-with-time-zone column types
are preserved in the Prisma 7 schema.

Deploy committed migrations with `npm run prisma:deploy`.

## Agent skills

The official `prisma-cli` and `prisma-client-api` skills from
[prisma/skills](https://github.com/prisma/skills) cover Prisma 7 commands and queries.
They are installed in the project skill directories for Agents/Codex, Claude,
Cursor, and Devin. The previous Prisma 8, Composer, and Platform skill bundles
have been removed.
