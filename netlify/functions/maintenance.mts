// Pengganti Vercel Cron di Netlify: memanggil /api/maintenance setiap hari
// pukul 18.00 UTC dengan rahasia yang sama (CRON_SECRET).
export default async function maintenance() {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return new Response("URL atau CRON_SECRET belum diatur.", { status: 500 });
  const response = await fetch(`${base}/api/maintenance`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` },
  });
  return new Response(null, { status: response.status });
}

export const config = { schedule: "0 18 * * *" };
