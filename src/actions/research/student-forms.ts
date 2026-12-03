/** @format */
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/actions/administration/accounts";
import { toActionError, ValidationError } from "@/lib/errors";
import { parseQuestionLines, researchDefinitionSchema, validateResearchResponse } from "@/lib/research/student-forms";
import { getOwnResearchResponse, getResearchForm, researchContext } from "@/server/repositories/student-research-forms";

const ADMIN = "/app/admin/research-forms";
const STUDENT = "/app/student/research-forms";
const version = z.coerce.number().int().min(0);

function fail(error: unknown): FormState {
  if (error instanceof z.ZodError) return { error: error.issues.map((issue) => issue.message).join(" ") };
  const result = toActionError(error);
  return result.ok ? {} : { error: result.error };
}
function refresh(id: string) {
  revalidatePath(ADMIN);
  revalidatePath(`${ADMIN}/${id}`);
  revalidatePath(`${ADMIN}/submissions`);
  revalidatePath(STUDENT);
  revalidatePath(`${STUDENT}/${id}`);
}

export async function saveStudentResearchFormAction(_previous: FormState, data: FormData): Promise<FormState> {
  try {
    const context = await researchContext("admin");
    const id = data.get("id") ? z.string().uuid().parse(data.get("id")) : null;
    if (id) {
      const current = await getResearchForm(context, id);
      if (!current || current.status !== "draft") throw new ValidationError("Hanya draft yang dapat disunting.");
    }
    const definition = researchDefinitionSchema.parse({
      title: data.get("title"), instructions: data.get("instructions"),
      questions: parseQuestionLines(z.string().max(220000).parse(data.get("questions"))),
    });
    const { data: saved, error } = await context.client.rpc("student_research_manage_form", {
      p_id: id, p_expected_version: version.parse(data.get("version") ?? 0),
      p_title: definition.title, p_instructions: definition.instructions, p_questions: definition.questions, p_status: "draft",
    });
    if (error) throw error;
    refresh(saved.id);
    return { ok: true, message: "Draft tersimpan. Periksa isi sebelum publikasi.", redirectTo: `${ADMIN}/${saved.id}` };
  } catch (error) { return fail(error); }
}

export async function setStudentResearchFormStatusAction(_previous: FormState, data: FormData): Promise<FormState> {
  try {
    const context = await researchContext("admin");
    const id = z.string().uuid().parse(data.get("id"));
    const status = z.enum(["published", "closed"]).parse(data.get("status"));
    const current = await getResearchForm(context, id);
    if (!current) throw new ValidationError("Formulir tidak ditemukan.");
    if (status === "published" && data.get("reviewed") !== "on") {
      throw new ValidationError("Konfirmasi pemeriksaan isi dan kesesuaian untuk mahasiswa sebelum publikasi.");
    }
    if (current.status === "draft" && status === "closed") throw new ValidationError("Publikasikan draft terlebih dahulu.");
    const { error } = await context.client.rpc("student_research_manage_form", {
      p_id: id, p_expected_version: version.parse(data.get("version")), p_title: current.title,
      p_instructions: current.instructions, p_questions: current.questions, p_status: status,
    });
    if (error) throw error;
    refresh(id);
    return { ok: true, message: status === "published" ? "Formulir dipublikasikan. Definisi pertanyaan kini terkunci." : "Penerimaan jawaban ditutup." };
  } catch (error) { return fail(error); }
}

export async function saveStudentResearchResponseAction(_previous: FormState, data: FormData): Promise<FormState> {
  try {
    const context = await researchContext("student");
    const id = z.string().uuid().parse(data.get("formId"));
    const form = await getResearchForm(context, id);
    if (!form) throw new ValidationError("Formulir tidak ditemukan.");
    const existing = await getOwnResearchResponse(context, id);
    if (existing?.status === "submitted") {
      refresh(id);
      return { ok: true, message: "Kiriman final sudah tersimpan dan tidak diubah.", redirectTo: `${STUDENT}/${id}` };
    }
    const submit = z.enum(["draft", "submit"]).parse(data.get("intent")) === "submit";
    const attested = data.get("attested") === "on";
    const rawAnswers: Record<string, unknown> = {};
    // No identity, tenant, student ID, or snapshot is accepted from the client.
    for (const [key, value] of data.entries()) {
      if (!key.startsWith("answer_")) continue;
      const questionId = key.slice(7);
      const question = form.questions.find((q) => q.id === questionId);
      if (!question) throw new ValidationError("Pertanyaan tidak dikenal.");
      if (value === "") continue;
      rawAnswers[questionId] = question.type === "rating" && typeof value === "string" ? Number(value) : value;
    }
    const payload = validateResearchResponse(form.questions, rawAnswers, {
      university: data.get("university") ?? "", faculty: data.get("faculty") ?? "", program: data.get("program") ?? "",
      provenance: "respondent_reported",
    }, submit, attested);
    const { error } = await context.client.rpc("student_research_save_response", {
      p_form_id: id, p_expected_revision: version.parse(data.get("revision") ?? 0), p_answers: payload.answers,
      p_affiliation: payload.affiliation, p_submit: submit, p_attested: attested,
    });
    if (error) throw error;
    refresh(id);
    return { ok: true, message: submit ? "Jawaban final telah dikirim dan dikunci." : "Draft tersimpan; belum dikirim kepada admin.", redirectTo: `${STUDENT}/${id}` };
  } catch (error) { return fail(error); }
}