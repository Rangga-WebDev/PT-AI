/** @format */

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { createLecturerAcademicPeriodAction, createLecturerCourseAction, createLecturerFacultyAction, createLecturerStudyProgramAction } from "@/actions/academics/lecturer";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { CreateAcademicPeriodForm, CreateCourseForm, CreateFacultyForm, CreateStudyProgramForm } from "@/features/administration/components/structure-forms";
import { CreateClassForm } from "@/features/classes/components/create-class-form";
import { requireLecturerAccess } from "@/lib/supabase/auth";
import { listLecturerAcademics } from "@/server/repositories/lecturer-academics";

export const metadata: Metadata = { title: "Akademik saya" };

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 border-t border-border pt-6">
    <div className="mb-5 space-y-1">
      <h2 id={`${id}-title`} className="font-heading text-h4 font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
    <div className="space-y-5">{children}</div>
  </section>;
}

function Records({ rows }: { rows: { id: string; name: string; detail: string }[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Belum ada data. Tambahkan melalui formulir di bawah.</p>;
  return <details>
    <summary className="cursor-pointer text-sm font-medium">Lihat seluruh data ({rows.length})</summary>
    <ul className="mt-3 divide-y divide-border">
      {rows.map((row) => <li key={row.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between sm:gap-4">
        <span className="text-sm">{row.name}</span>
        <span className="text-xs text-muted-foreground">{row.detail}</span>
      </li>)}
    </ul>
  </details>;
}

export default async function LecturerAcademicsPage() {
  await requireLecturerAccess();
  const { organization, faculties, programs, courses, periods, classes } = await listLecturerAcademics();
  const ready = courses.length > 0 && periods.length > 0;
  return <PageContainer>
    <PageHeader eyebrow="Dosen · Struktur akademik" title="Akademik saya"
      description="Siapkan fakultas, program studi, mata kuliah, dan periode sesuai kebutuhan pengajaran, lalu buat kelas Anda."
      actions={<Link href="/app/lecturer/classes" className={buttonVariants({ variant: "outline" })}>Kelas yang diampu</Link>} />
    <div className="space-y-2 border-l-2 border-border pl-4 text-sm">
      <p>Institusi akun: <strong>{organization.name}</strong> <span className="text-muted-foreground">({organization.code})</span></p>
      <p className="max-w-3xl text-muted-foreground">Semua data dan pilihan di halaman ini hanya untuk institusi akun Anda. Nama institusi tidak menentukan atau membuktikan asal universitas mahasiswa. Bila penempatan institusi akun keliru, hubungi administrator; halaman ini tidak memindahkan akun atau mahasiswa.</p>
      <p className="text-muted-foreground">Fakultas, prodi, mata kuliah, dan periode digunakan bersama dalam institusi. Kelas baru hanya ditugaskan kepada Anda.</p>
    </div>
    <nav aria-label="Bagian akademik" className="flex flex-wrap gap-x-5 gap-y-3 text-sm underline underline-offset-4">
      <a href="#buat-kelas">Buat kelas</a><a href="#fakultas">Fakultas</a><a href="#prodi">Program studi / jurusan</a><a href="#mata-kuliah">Mata kuliah</a><a href="#periode">Periode</a>
    </nav>
    <div className="space-y-10">
      <Section id="buat-kelas" title="Buat kelas" description="Kelas dimulai sebagai draf. Anda otomatis menjadi koordinator, tanpa penugasan admin.">
        {ready ? <CreateClassForm courses={courses} periods={periods.map((p) => ({ id: p.id, name: p.name, isActive: p.is_active }))} /> :
          <p className="text-sm">Lengkapi <a href="#mata-kuliah" className="underline">mata kuliah</a> dan <a href="#periode" className="underline">periode akademik</a> terlebih dahulu. Jika induknya belum ada, mulai dari <a href="#fakultas" className="underline">fakultas</a> lalu program studi.</p>}
        <p className="text-sm text-muted-foreground">Setelah dibuat, Anda diarahkan ke kelas sendiri. Siapkan materi, terbitkan kelas, lalu buka Mahasiswa untuk membagikan kode bergabung dan menyetujui permintaan mahasiswa.</p>
        {classes.length > 0 && <ul className="divide-y divide-border" aria-label="Kelas saya">
          {classes.map((c) => <li key={c.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
            <Link href={`/app/lecturer/classes/${c.id}`} className="text-sm font-medium underline underline-offset-4">{c.name}</Link>
            <span className="text-xs text-muted-foreground">{c.academic_periods.name} · {c.status === "draft" ? "Draf" : c.status === "published" ? "Terbit" : "Arsip"}</span>
          </li>)}
        </ul>}
      </Section>
      <Section id="fakultas" title="Fakultas" description="Gunakan fakultas yang tersedia atau tambahkan fakultas di institusi akun Anda.">
        <Records rows={faculties.map((f) => ({ ...f, detail: f.code }))} />
        <CreateFacultyForm action={createLecturerFacultyAction} />
      </Section>
      <Section id="prodi" title="Program studi / jurusan" description="Jurusan dicatat sebagai program studi di bawah fakultas, bukan sebagai institusi baru.">
        <Records rows={programs.map((p) => ({ ...p, detail: `${p.code} · ${p.degree_level.toUpperCase()} · ${p.faculties.name}` }))} />
        {faculties.length ? <CreateStudyProgramForm action={createLecturerStudyProgramAction} faculties={faculties.map((f) => ({ id: f.id, label: `${f.code} · ${f.name}` }))} /> :
          <p className="text-sm"><a href="#fakultas" className="underline">Tambahkan fakultas terlebih dahulu.</a></p>}
      </Section>
      <Section id="mata-kuliah" title="Mata kuliah" description="Nama dan kode diisi sendiri; tidak terbatas pada daftar mata kuliah bawaan.">
        <Records rows={courses.map((c) => ({ ...c, detail: `${c.code} · ${c.credits} SKS · ${c.study_programs.name}` }))} />
        {programs.length ? <CreateCourseForm action={createLecturerCourseAction} studyPrograms={programs.map((p) => ({ id: p.id, label: `${p.code} · ${p.name} · ${p.faculties.name}` }))} /> :
          <p className="text-sm"><a href="#prodi" className="underline">Tambahkan program studi terlebih dahulu.</a></p>}
      </Section>
      <Section id="periode" title="Periode akademik" description="Buat periode dengan rentang tanggal yang sesuai. Periode lama tetap tersedia untuk dipilih.">
        <Records rows={periods.map((p) => ({ ...p, detail: `${p.code} · ${p.start_date} – ${p.end_date}${p.is_active ? " · Aktif" : ""}` }))} />
        <CreateAcademicPeriodForm action={createLecturerAcademicPeriodAction} />
      </Section>
    </div>
  </PageContainer>;
}