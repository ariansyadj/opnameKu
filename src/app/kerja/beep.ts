// Bunyi beep pendek via WebAudio: sukses = nada tinggi, gagal = nada rendah.
// Dilewati bila pengguna mengaktifkan prefers-reduced-motion.
let ctx: AudioContext | null = null;
let reduced: boolean | null = null;

export function beep(ok: boolean) {
  if (reduced === null && typeof window !== "undefined") {
    reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  if (reduced) return;
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.value = ok ? 880 : 220;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    osc.start(t);
    osc.stop(t + 0.16);
  } catch {
    // Audio tidak tersedia — abaikan, jangan ganggu kerja.
  }
}
