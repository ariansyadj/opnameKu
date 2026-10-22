import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { Card, PageTitle, PrimaryButton } from "@/components/ui";
import { ubahPeran } from "./actions";

const PESAN_GAGAL: Record<string, string> = {
  "peran-sendiri": "Tidak bisa mengubah peran diri sendiri.",
  "pengguna-tak-ada": "Pengguna tidak ditemukan.",
};

const LABEL_PERAN: Record<string, string> = {
  ADMIN: "Admin",
  OPERATOR: "Operator",
  VIEWER: "Viewer",
};

export default async function PenggunaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sesi = await requireRole("ADMIN");
  const sayaId = (sesi.user as { id: string }).id;
  const sp = await searchParams;
  const gagal = typeof sp.gagal === "string" ? (PESAN_GAGAL[sp.gagal] ?? "Gagal.") : undefined;

  const users = await db.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, role: true },
  });

  return (
    <div>
      <PageTitle
        title="Pengguna"
        subtitle="Kelola peran pengguna: Admin, Operator, atau Viewer."
      />

      {gagal ? (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {gagal}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="bg-navy text-left text-white">
                <th className="px-3 py-2.5">Nama</th>
                <th className="px-3 py-2.5">Email</th>
                <th className="px-3 py-2.5">Peran</th>
                <th className="px-3 py-2.5">Ubah Peran</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const saya = u.id === sayaId;
                return (
                  <tr key={u.id} className="border-t border-line">
                    <td className="px-3 py-2.5 font-medium">
                      {u.name}
                      {saya ? (
                        <span className="ml-2 rounded-full bg-navy px-2 py-0.5 text-[11px] font-semibold text-white">
                          Saya
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">{u.email}</td>
                    <td className="px-3 py-2.5">{LABEL_PERAN[u.role] ?? u.role}</td>
                    <td className="px-3 py-2.5">
                      {saya ? (
                        <span className="text-xs text-gray-500">
                          Peran sendiri tidak bisa diubah di sini.
                        </span>
                      ) : (
                        <form
                          action={ubahPeran.bind(null, u.id)}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <select
                            name="role"
                            defaultValue={u.role}
                            className="rounded-lg border border-line bg-white px-3 py-2"
                            aria-label={`Peran untuk ${u.name}`}
                          >
                            <option value="ADMIN">Admin</option>
                            <option value="OPERATOR">Operator</option>
                            <option value="VIEWER">Viewer</option>
                          </select>
                          <PrimaryButton type="submit" className="px-3 py-2 text-sm">
                            Simpan
                          </PrimaryButton>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-gray-500">
                    Belum ada pengguna.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
