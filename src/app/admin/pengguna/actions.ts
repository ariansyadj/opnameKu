"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";

const PERAN = ["ADMIN", "OPERATOR", "VIEWER"] as const;

export async function ubahPeran(userId: string, formData: FormData) {
  const sesi = await requireRole("ADMIN");
  const sayaId = (sesi.user as { id: string }).id;

  // Cek sederhana: admin tidak boleh mengubah perannya sendiri
  // (menjadi non-ADMIN) — tolak bila target adalah dirinya sendiri.
  if (userId === sayaId) redirect("/admin/pengguna?gagal=peran-sendiri");

  const peran = z.enum(PERAN).parse(
    typeof formData.get("role") === "string" ? formData.get("role") : "",
  );

  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target) redirect("/admin/pengguna?gagal=pengguna-tak-ada");

  await db.user.update({ where: { id: userId }, data: { role: peran } });
  revalidatePath("/admin/pengguna");
}
