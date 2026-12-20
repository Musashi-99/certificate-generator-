import { PrismaClient } from "@prisma/client";

const globals = globalThis as unknown as { prisma?: PrismaClient };
export const db = globals.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globals.prisma = db;
