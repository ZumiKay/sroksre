import { PrismaClient } from "@/prisma/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Production checks DATABASE_APP_URL first: a URL you set yourself, which the
// Vercel Neon integration can't overwrite (it manages
// DATABASE_PROD_POSTGRES_PRISMA_URL, which points at its own `neondb`).
const envName = (
  process.env.NODE_ENV === "production"
    ? ["DATABASE_APP_URL", "DATABASE_PROD_POSTGRES_PRISMA_URL", "DATABASE_URL"]
    : ["DATABASE_URL"]
).find((name) => process.env[name]);
const connectionString = envName ? process.env[envName] : undefined;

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
