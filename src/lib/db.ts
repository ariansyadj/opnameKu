import { PrismaClient } from "@prisma/client";

// Singleton Prisma Client — HANYA dipakai di sisi server
// (server component, server action, route handler). Jangan pernah
// mengimpor file ini dari komponen client ("use client").
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
