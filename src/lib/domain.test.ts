import { describe, expect, it } from "vitest";
import {
  calcRekap,
  cleanPrice,
  combinedSystemStock,
  normalizeSku,
  resolveCodeToProduct,
  syncStatusFor,
} from "./domain";

describe("normalizeSku", () => {
  it("menyamakan angka dan teks", () => {
    expect(normalizeSku(123)).toBe("123");
    expect(normalizeSku("123")).toBe("123");
  });
  it("membersihkan ekor .0 ala Excel", () => {
    expect(normalizeSku("123.0")).toBe("123");
    expect(normalizeSku("BPLT-G01-000280.0")).toBe("BPLT-G01-000280");
    expect(normalizeSku(456.0)).toBe("456");
  });
  it("tidak merusak SKU normal", () => {
    expect(normalizeSku("BPLT-G01-000280")).toBe("BPLT-G01-000280");
    expect(normalizeSku("  INX0984-6 ")).toBe("INX0984-6");
  });
  it("null/undefined → string kosong", () => {
    expect(normalizeSku(null)).toBe("");
    expect(normalizeSku(undefined)).toBe("");
  });
});

describe("cleanPrice", () => {
  it('membersihkan "Rp … Tampilkan Grup Harga"', () => {
    expect(cleanPrice("Rp 12.500 Tampilkan Grup Harga")).toBe(12500);
    expect(cleanPrice("Rp 1.250.000 Tampilkan Grup Harga")).toBe(1250000);
  });
  it("angka dibiarkan", () => {
    expect(cleanPrice(5000)).toBe(5000);
  });
  it("kosong → null", () => {
    expect(cleanPrice("")).toBeNull();
    expect(cleanPrice(null)).toBeNull();
    expect(cleanPrice("Tampilkan Grup Harga")).toBeNull();
  });
});

describe("resolveCodeToProduct", () => {
  const products = [
    { id: "p1", sku: "INX0984-6" },
    { id: "p2", sku: "BPLT-G01-000280" },
  ];
  const aliases = [
    { code: "ALIAS-A", productId: "p1" },
    { code: "8899", productId: "p2" },
  ];
  it("SKU induk langsung cocok", () => {
    expect(resolveCodeToProduct("INX0984-6", products, aliases)).toEqual({
      productId: "p1",
      viaAlias: false,
    });
  });
  it("kode alias → induk", () => {
    expect(resolveCodeToProduct("ALIAS-A", products, aliases)).toEqual({
      productId: "p1",
      viaAlias: true,
    });
  });
  it("alias angka-vs-teks dinormalisasi", () => {
    expect(resolveCodeToProduct(8899, products, aliases)).toEqual({
      productId: "p2",
      viaAlias: true,
    });
  });
  it("kode tak dikenal → null", () => {
    expect(resolveCodeToProduct("TIDAK-ADA", products, aliases)).toBeNull();
  });
});

describe("combinedSystemStock", () => {
  it("menjumlah stok induk + semua alias", () => {
    const stock = new Map([
      ["INX0984-6", 10],
      ["ALIAS-A", 4],
      ["ALIAS-B", 6],
    ]);
    expect(combinedSystemStock("INX0984-6", ["ALIAS-A", "ALIAS-B"], stock)).toBe(20);
  });
  it("alias yang tidak ada di snapshot dihitung 0", () => {
    const stock = new Map([["INX0984-6", 10]]);
    expect(combinedSystemStock("INX0984-6", ["ALIAS-X"], stock)).toBe(10);
  });
});

describe("calcRekap", () => {
  it("sesuai: fisik sama dengan terkoreksi", () => {
    const r = calcRekap({ snapshot: 20, mutasiMasuk: 5, mutasiKeluar: 3, fisikMode1: 22, fisikMode2: 0 });
    expect(r).toEqual({ mutasi: 2, terkoreksi: 22, fisik: 22, selisih: 0, status: "SESUAI" });
  });
  it("kurang: fisik di bawah terkoreksi", () => {
    const r = calcRekap({ snapshot: 20, mutasiMasuk: 0, mutasiKeluar: 5, fisikMode1: 10, fisikMode2: 2 });
    expect(r).toEqual({ mutasi: -5, terkoreksi: 15, fisik: 12, selisih: -3, status: "KURANG" });
  });
  it("lebih: fisik di atas terkoreksi", () => {
    const r = calcRekap({ snapshot: 10, mutasiMasuk: 0, mutasiKeluar: 0, fisikMode1: 13, fisikMode2: 0 });
    expect(r).toEqual({ mutasi: 0, terkoreksi: 10, fisik: 13, selisih: 3, status: "LEBIH" });
  });
});

describe("syncStatusFor", () => {
  const products = [{ id: "p1", sku: "INX0984-6" }];
  const aliases = [{ code: "ALIAS-A", productId: "p1", position: 2 }];
  it("SKU sudah di Master → SUDAH_ADA", () => {
    expect(syncStatusFor("INX0984-6", products, aliases)).toEqual({
      kind: "SUDAH_ADA",
      productId: "p1",
    });
  });
  it("kode alias → SEBAGAI_ALIAS + induk", () => {
    expect(syncStatusFor("ALIAS-A", products, aliases)).toEqual({
      kind: "SEBAGAI_ALIAS",
      productId: "p1",
      productSku: "INX0984-6",
      position: 2,
    });
  });
  it("SKU baru → BARU", () => {
    expect(syncStatusFor("SKU-BARU-1", products, aliases)).toEqual({ kind: "BARU" });
  });
  it("angka-vs-teks dinormalisasi saat sinkron", () => {
    expect(syncStatusFor(123.0, [{ id: "p9", sku: "123" }], [])).toEqual({
      kind: "SUDAH_ADA",
      productId: "p9",
    });
  });
});
