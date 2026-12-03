/* eslint-disable @typescript-eslint/no-require-imports */
/* global require, console, process */

const { PrismaClient } = require("@prisma/client");
const { execFileSync } = require("node:child_process");

const migrationName = "20261203020000_enterprise_finance_procurement_inventory";
const prisma = new PrismaClient();

async function main() {
  const failedMigrations = await prisma.$queryRaw`
    SELECT migration_name
    FROM "_prisma_migrations"
    WHERE migration_name = ${migrationName}
      AND finished_at IS NULL
      AND rolled_back_at IS NULL
    LIMIT 1
  `;

  await prisma.$disconnect();

  if (failedMigrations.length === 0) {
    console.log(`No failed ${migrationName} migration needs recovery.`);
    return;
  }

  console.warn(
    `Recovering failed migration ${migrationName}: marking it rolled back so the corrected, idempotent migration can be retried.`
  );

  execFileSync(
    "npx",
    ["prisma", "migrate", "resolve", "--rolled-back", migrationName],
    {
      cwd: process.cwd(),
      env: process.env,
      stdio: "inherit"
    }
  );
}

main().catch(async (error) => {
  console.error("Failed to inspect or recover the enterprise finance migration.", error);
  await prisma.$disconnect().catch(() => {});
  process.exitCode = 1;
});
