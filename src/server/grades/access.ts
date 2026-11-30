/** @format */
import "server-only";
import { z } from "zod";
import { AuthorizationError } from "@/lib/errors";
import { hasRole, requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { unwrap } from "@/server/repositories/shared";

/** Selalu periksa organisasi/keanggotaan, termasuk bagi admin; tidak memakai service role. */
export async function requireGradebookAccess(classId: string, studentId?: string) {
  z.string().uuid().parse(classId);
  if (studentId) z.string().uuid().parse(studentId);
  const user = await requireRoleOrThrow("admin", "lecturer", "student");
  const client = await createClient();
  const classes = unwrap(await client.from("classes")
    .select("id, courses!inner(organization_id)").eq("id", classId)
    .eq("courses.organization_id", user.organizationId).is("deleted_at", null), "gradebook.classAccess");
  if (!classes.length) throw new AuthorizationError();
  if (hasRole(user, "admin")) return { client, studentId };
  if (hasRole(user, "lecturer")) {
    const assigned = unwrap(await client.from("class_lecturers").select("id")
      .eq("class_id", classId).eq("lecturer_id", user.id), "gradebook.lecturerAccess");
    if (assigned.length) return { client, studentId };
  }
  if (!hasRole(user, "student") || (studentId && studentId !== user.id)) throw new AuthorizationError();
  const enrolled = unwrap(await client.from("enrollments").select("id")
    .eq("class_id", classId).eq("student_id", user.id).eq("status", "active"), "gradebook.studentAccess");
  if (!enrolled.length) throw new AuthorizationError();
  return { client, studentId: user.id };
}