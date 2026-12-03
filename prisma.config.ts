import "dotenv/config";
import { defineConfig, env } from "prisma/config";

const DATABASE_URL =
  process.env.NODE_ENV === "production"
    ? "DATABASE_PROD_POSTGRES_PRISMA_URL"
    : "DATABASE_URL";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx --tsconfig tsconfig.json prisma/seed.ts",
  },
  datasource: {
    url: env(DATABASE_URL),
  },
});
