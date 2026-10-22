import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

// Arahkan ke area kerja sesuai peran.

export default async function Home() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const role = (session.user as { role?: string }).role ?? "OPERATOR";
  if (role === "ADMIN") redirect("/admin");
  redirect("/kerja");
}
