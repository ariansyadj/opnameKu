// Seed akun demo — dibuat LEWAT mekanisme Better Auth agar hash kata sandi cocok.
// Jalankan: npm run db:seed   (pastikan DATABASE_URL & BETTER_AUTH_SECRET terisi)
import { auth } from "../src/lib/auth.ts";
import { db } from "../src/lib/db.ts";

const DEMO_ACCOUNTS = [
  { name: "Admin", email: "admin@opnameku.local", password: "admin123", role: "ADMIN" },
  { name: "Operator", email: "operator@opnameku.local", password: "operator123", role: "OPERATOR" },
  { name: "Viewer", email: "viewer@opnameku.local", password: "viewer123", role: "VIEWER" },
];

async function main() {
  for (const acc of DEMO_ACCOUNTS) {
    const existing = await db.user.findUnique({ where: { email: acc.email } });
    if (!existing) {
      // signUpEmail = mekanisme resmi Better Auth (hash scrypt bawaan).
      const res = await auth.api.signUpEmail({
        body: { name: acc.name, email: acc.email, password: acc.password },
      });
      console.log("dibuat:", acc.email, "->", res?.user?.email ?? "ok");
    }
    await db.user.update({
      where: { email: acc.email },
      data: { role: acc.role, emailVerified: true },
    });
    console.log("peran:", acc.email, "=", acc.role);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
