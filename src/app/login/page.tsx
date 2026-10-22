"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Card, Field, PrimaryButton, TextInput } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { error } = await authClient.signIn.email({ email, password });
    setLoading(false);
    if (error) {
      setError("Email atau kata sandi salah. Coba lagi.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper p-4">
      <Card className="w-full max-w-sm p-6">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-navy text-2xl font-bold text-white">
            O
          </div>
          <h1 className="text-2xl font-bold text-navy">OpnameKu</h1>
          <p className="text-sm text-gray-500">Masuk untuk mulai opname</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Email">
            <TextInput
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@opnameku.local"
            />
          </Field>
          <Field label="Kata sandi">
            <TextInput
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </Field>
          {error ? (
            <p role="alert" className="rounded-lg bg-badge-lebih px-3 py-2 text-sm text-red-900">
              {error}
            </p>
          ) : null}
          <PrimaryButton type="submit" disabled={loading} className="w-full">
            {loading ? "Memeriksa…" : "Masuk"}
          </PrimaryButton>
        </form>
        <p className="mt-4 text-center text-xs text-gray-400">
          Akun demo: admin@opnameku.local / admin123
        </p>
      </Card>
    </main>
  );
}
