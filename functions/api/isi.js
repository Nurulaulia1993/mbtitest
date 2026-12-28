// Menyimpan peserta Tes Administrasi Kelas. Tidak ada jalur untuk membaca data dari luar.
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const BIDANG = 6, SOAL = 12;

export async function onRequestPost({ request, env }) {
  const asal = request.headers.get("origin");
  if (asal && new URL(asal).host !== new URL(request.url).host) return J({ pesan: "Ditolak" }, 403);
  let b;
  try {
    const t = await request.text();
    if (t.length > 2000) return J({ pesan: "Terlalu panjang" }, 413);
    b = JSON.parse(t);
  } catch { return J({ pesan: "Format salah" }, 400); }
  if (!b || typeof b !== "object") return J({ pesan: "Format salah" }, 400);
  const kini = new Date().toISOString();
  try {
    if (b.aksi === "mulai") {
      if (b.situs) return J({ id: crypto.randomUUID() }); // jebakan robot, tidak disimpan
      const nama = String(b.nama ?? "").replace(/\s+/g, " ").trim(), email = String(b.email ?? "").trim().toLowerCase();
      let hp = String(b.hp ?? "").replace(/\D/g, "");
      if (hp.startsWith("0")) hp = "62" + hp.slice(1); else if (hp.startsWith("8")) hp = "62" + hp;
      const salah = {};
      if (nama.length < 2 || nama.length > 80) salah.nama = "Tulis nama Anda";
      if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) salah.email = "Alamat email belum benar";
      if (!/^628\d{7,11}$/.test(hp)) salah.hp = "Nomor HP belum benar, contoh 081234567890";
      if (Object.keys(salah).length) return J({ salah }, 422);
      const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM peserta WHERE mulai > ?").bind(new Date(Date.now() - 864e5).toISOString()).first();
      if (n >= 3000) return J({ pesan: "Sedang ramai" }, 429);
      const id = crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO peserta (id,nama,email,hp,boleh,mulai) VALUES (?,?,?,?,?,?)").bind(id, nama, email, hp, b.boleh === true ? 1 : 0, kini),
        env.DB.prepare("DELETE FROM peserta WHERE mulai < ?").bind(new Date(Date.now() - 365 * 864e5).toISOString()),
      ]);
      return J({ id });
    }
    if (b.aksi === "selesai") {
      const a = b.jawaban;
      if (typeof b.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id) || !Array.isArray(a) || a.length !== SOAL || !a.every((v) => v === 0 || v === 1 || v === 2)) return J({ pesan: "Format salah" }, 400);
      const bidang = Array(BIDANG).fill(0);
      a.forEach((v, i) => (bidang[i % BIDANG] += 2 - v));
      const skor = Math.round((bidang.reduce((x, y) => x + y, 0) / (SOAL * 2)) * 100);
      const r = await env.DB.prepare("UPDATE peserta SET selesai=?, skor=?, bidang=?, jawaban=?, kali=kali+1 WHERE id=?").bind(kini, skor, JSON.stringify(bidang), JSON.stringify(a), b.id).run();
      return J({ ok: r.meta.changes > 0 });
    }
    return J({ pesan: "Aksi tidak dikenal" }, 400);
  } catch (e) {
    console.error(e);
    return J({ pesan: "Belum tersimpan" }, 500);
  }
}
export const onRequest = () => J({ pesan: "Tidak tersedia" }, 405);
