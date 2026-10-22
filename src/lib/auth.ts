import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { db } from "./db.ts";

// Better Auth: login email + kata sandi, sesi tersimpan di database,
// hash kata sandi bawaan Better Auth (scrypt) — tanpa bcryptjs.
const isPostgres = (process.env.DATABASE_URL ?? "").startsWith("postgres");

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: isPostgres ? "postgresql" : "sqlite" }),
  emailAndPassword: { enabled: true },
  session: { expiresIn: 60 * 60 * 24 * 7 }, // 7 hari
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "OPERATOR", required: false },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
