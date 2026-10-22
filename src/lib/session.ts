import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

// Ambil sesi di server component / server action.
// Kembalikan null bila belum login (jangan redirect di sini agar
// pemanggil bisa memilih perilakunya sendiri).
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

export type Role = "ADMIN" | "OPERATOR" | "VIEWER";

// Wajib login; bila tidak, lempar ke /login.
export async function requireUser() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  return session;
}

// Wajib login + salah satu peran yang diizinkan.
export async function requireRole(...roles: Role[]) {
  const session = await requireUser();
  const role = (session.user as { role?: string }).role ?? "OPERATOR";
  if (!roles.includes(role as Role)) redirect("/login?denied=1");
  return session;
}
