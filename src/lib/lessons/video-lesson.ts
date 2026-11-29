/** @format */

/**
 * Agen video materi: menyusun naskah video pembelajaran dari isi modul tanpa
 * layanan luar. Video diputar di peramban (slide + narasi suara + karakter),
 * sehingga tidak ada render, unggahan, atau biaya penyimpanan.
 */

import { learnCourse, normalize, splitSentences } from "@/lib/exams/self-agent";

export type LessonSlide = {
  kind: "pembuka" | "konsep" | "poin" | "ringkasan" | "refleksi";
  heading: string;
  body: string[];
  narration: string;
};

const MAX_SLIDES = 14;

function trim(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6))}…`;
}

function cap(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function buildVideoLesson(input: { title: string; text: string }): LessonSlide[] {
  const text = input.text.slice(0, 150000);
  const knowledge = learnCourse([{ id: "m", title: input.title, text }]);
  const doc = knowledge.docs[0];
  if (!doc || doc.sentences.length < 2) return [];

  const scores = knowledge.termScores.get("m") ?? new Map<string, number>();
  const topTerms = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  const rank = new Map(topTerms.slice(0, 30).map((t, i) => [t, 1 / (1 + i * 0.2)]));
  const scoreSentence = (s: string) => {
    const n = normalize(s);
    let sc = 0;
    for (const [t, r] of rank) if (n.includes(t)) sc += r;
    return sc / Math.sqrt(n.split(" ").length);
  };

  const used = new Set<string>();
  const slides: LessonSlide[] = [];
  const main = topTerms.slice(0, 5);

  slides.push({
    kind: "pembuka",
    heading: input.title,
    body: main.length ? [`Fokus: ${main.slice(0, 4).join(", ")}`] : [],
    narration: `Halo, saya Gustaf. Hari ini kita belajar tentang ${input.title}. ${
      main.length ? `Kita akan membahas ${main.slice(0, 3).join(", ")}, dan kaitannya satu sama lain.` : ""
    } Simak baik-baik, lalu jawab pertanyaan refleksi di akhir.`,
  });

  // Satu slide untuk setiap definisi penting, urut kemunculan di modul.
  for (const def of knowledge.definitions.slice(0, 6)) {
    used.add(def.sentence);
    const support = doc.sentences
      .filter((s) => !used.has(s) && normalize(s).includes(normalize(def.term)))
      .sort((a, b) => scoreSentence(b) - scoreSentence(a))
      .slice(0, 2);
    support.forEach((s) => used.add(s));
    slides.push({
      kind: "konsep",
      heading: cap(def.term),
      body: [cap(trim(def.meaning, 220)), ...support.map((s) => trim(s, 200))],
      narration: `${cap(def.term)} ${def.verb} ${def.meaning}. ${support.join(" ")}`,
    });
  }

  // Poin-poin utama: kalimat paling padat konsep, dikelompokkan per tiga.
  const ranked = doc.sentences
    .filter((s) => !used.has(s))
    .map((s, i) => ({ s, i, sc: scoreSentence(s) }))
    .sort((a, b) => b.sc - a.sc)
    .slice(0, Math.max(0, (MAX_SLIDES - slides.length - 2) * 3))
    .sort((a, b) => a.i - b.i);
  for (let i = 0; i < ranked.length && slides.length < MAX_SLIDES - 2; i += 3) {
    const group = ranked.slice(i, i + 3).map((r) => r.s);
    const focus = topTerms.find((t) => group.some((g) => normalize(g).includes(t)));
    slides.push({
      kind: "poin",
      heading: focus ? cap(focus) : "Poin penting",
      body: group.map((s) => trim(s, 200)),
      narration: group.join(" "),
    });
  }

  const summaryTerms = main.slice(0, 5);
  slides.push({
    kind: "ringkasan",
    heading: "Ringkasan",
    body: summaryTerms.map((t) => {
      const d = knowledge.definitions.find((x) => normalize(x.term) === t);
      return d ? `${cap(d.term)}: ${trim(d.meaning, 120)}` : cap(t);
    }),
    narration: `Mari kita rangkum. Konsep kunci materi ini adalah ${summaryTerms.join(", ")}. Pahami pengertian masing-masing dan bagaimana konsep-konsep itu saling berhubungan.`,
  });

  const [a, b] = main;
  slides.push({
    kind: "refleksi",
    heading: "Refleksi",
    body: [
      a && b ? `Bagaimana hubungan ${a} dan ${b} dalam kehidupan kampus atau masyarakat?` : "Apa gagasan terpenting dari materi ini?",
      "Berikan satu contoh nyata dan alasan Anda.",
    ],
    narration: `Sekarang giliran Anda berpikir kritis. ${
      a && b ? `Bagaimana hubungan ${a} dan ${b} dalam kehidupan kampus atau masyarakat?` : "Apa gagasan terpenting dari materi ini?"
    } Berikan satu contoh nyata beserta alasannya. Sampai jumpa di materi berikutnya.`,
  });

  return slides;
}

/** Perkiraan durasi narasi (±150 kata per menit). */
export function lessonMinutes(slides: LessonSlide[]) {
  const words = slides.reduce((n, s) => n + s.narration.split(/\s+/).length, 0);
  return Math.max(1, Math.round(words / 150));
}

export { splitSentences };
