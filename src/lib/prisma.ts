import { PrismaClient } from "@/prisma/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString =
  process.env.NODE_ENV === "production"
    ? process.env.DATABASE_PROD_POSTGRES_PRISMA_URL || process.env.DATABASE_URL
    : process.env.DATABASE_URL;

// Logged once per server start so the deployment logs show which database is in
// use. Host, database and user only; the password is never logged.
// console.error because next.config.js strips every other console call from
// production builds.
const describeDatabase = (url: string | undefined): string => {
  if (!url) return "no database URL set";
  try {
    const { hostname, pathname, username } = new URL(url);
    return `${username}@${hostname}/${pathname.slice(1)}`;
  } catch {
    return "database URL could not be parsed";
  }
};
if (!globalThis.prismaGlobal) {
  console.error(
    `[db] ${process.env.DATABASE_PROD_POSTGRES_PRISMA_URL && process.env.NODE_ENV === "production" ? "DATABASE_PROD_POSTGRES_PRISMA_URL" : "DATABASE_URL"} -> ${describeDatabase(connectionString)}`,
  );
}

const adapter = new PrismaPg({ connectionString });

const prismaClientSingleton = () => {
  return new PrismaClient({ adapter });
};

declare global {
  var prismaGlobal: undefined | ReturnType<typeof prismaClientSingleton>;
}

const Prisma = globalThis.prismaGlobal ?? prismaClientSingleton();

export default Prisma;

if (process.env.NODE_ENV !== "production") globalThis.prismaGlobal = Prisma;
