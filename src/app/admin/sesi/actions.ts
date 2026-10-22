"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";

async function adminId(): Promise<string> {
  const sesi = await requireRole("ADMIN");
  return (sesi.user as { id: string }).id;
}

function teks(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v.trim() : "";
}

// ─── Buat sesi opname baru ───
export async function buatSesi(formData: FormData) {
  const userId = await adminId();
  const v = z
    .object({
      branch: z.string().min(1, "Cabang wajib diisi"),
      tanggal: z.string().min(1, "Tanggal wajib diisi"),
      snapshotId: z.string().min(1, "Snapshot wajib dipilih"),
    })
    .parse({
      branch: teks(formData.get("branch")),
      tanggal: teks(formData.get("tanggal")),
      snapshotId: teks(formData.get("snapshotId")),
    });

  const snapshot = await db.snapshot.findUnique({ where: { id: v.snapshotId } });
  if (!snapshot) redirect("/admin/sesi?gagal=snapshot-tak-ada");

  const tanggal = new Date(`${v.tanggal}T00:00:00`);
  if (Number.isNaN(tanggal.getTime())) redirect("/admin/sesi?gagal=tanggal-salah");

  await db.opnameSession.create({
    data: {
      branch: v.branch,
      date: tanggal,
      snapshotId: v.snapshotId,
      status: "BERJALAN",
      createdBy: userId,
    },
  });
  revalidatePath("/admin/sesi");
}

// ─── BERJALAN → REVIEW ───
export async function keReview(id: string) {
  await adminId();
  await db.opnameSession.updateMany({
    where: { id, status: "BERJALAN" },
    data: { status: "REVIEW" },
  });
  revalidatePath("/admin/sesi");
}

// ─── → TERKUNCI (dari BERJALAN atau REVIEW) ───
export async function kunciSesi(id: string) {
  await adminId();
  await db.opnameSession.updateMany({
    where: { id, status: { in: ["BERJALAN", "REVIEW"] } },
    data: { status: "TERKUNCI" },
  });
  revalidatePath("/admin/sesi");
}
