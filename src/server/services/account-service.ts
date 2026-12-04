/** @format */

import "server-only";

import crypto from "node:crypto";

import { AppError } from "@/lib/errors";
import { withAuditedAdmin } from "@/lib/supabase/admin";

export interface CreateAccountParams {
  actorId: string;
  organizationId: string;
  email: string;
  fullName: string;
  identifier: string;
  role: "student" | "lecturer" | "admin";
  studyProgramId?: string | undefined;
}

export interface CreateAccountResult {
  profileId: string;
  temporaryPassword: string;
}

// Kata sandi awal dibuat acak dan hanya dikembalikan sekali kepada
// administrator; tidak disimpan di mana pun dalam bentuk terbaca.
function generateTemporaryPassword(): string {
  return `Ptai-${crypto.randomBytes(9).toString("base64url")}`;
}

/**
 * Pembuatan akun memerlukan service role karena menulis ke auth.users,
 * sehingga seluruh langkahnya dibungkus audit (LOCK-TECH-021).
 */
export async function createAccount(
  params: CreateAccountParams,
): Promise<CreateAccountResult> {
  const temporaryPassword = generateTemporaryPassword();

  const profileId = await withAuditedAdmin(
    {
      actorId: params.actorId,
      action: "account.create",
      subjectTable: "profiles",
    },
    async (admin) => {
      const { data: created, error: createError } =
        await admin.auth.admin.createUser({
          email: params.email,
          password: temporaryPassword,
          email_confirm: true,
        });

      if (createError || !created.user) {
        throw new AppError(
          "CONFLICT",
          "Akun dengan surel tersebut tidak dapat dibuat. Periksa kembali surelnya.",
          createError?.message,
        );
      }

      const userId = created.user.id;

      const { error: profileError } = await admin.from("profiles").insert({
        id: userId,
        organization_id: params.organizationId,
        study_program_id: params.studyProgramId ?? null,
        full_name: params.fullName,
        identifier: params.identifier,
      });

      if (profileError) {
        // Membatalkan pembuatan auth user agar tidak meninggalkan akun yatim.
        await admin.auth.admin.deleteUser(userId);
        throw new AppError(
          "CONFLICT",
          "NIM/NIDN tersebut sudah dipakai pengguna lain.",
          profileError.message,
        );
      }

      const { data: role } = await admin
        .from("roles")
        .select("id")
        .eq("key", params.role)
        .maybeSingle();

      if (!role) {
        throw new AppError("UNEXPECTED", "Peran tidak ditemukan.");
      }

      const { error: assignmentError } = await admin
        .from("role_assignments")
        .insert({
          profile_id: userId,
          role_id: role.id,
          organization_id: params.organizationId,
          granted_by: params.actorId,
        });

      if (assignmentError) {
        throw new AppError(
          "UNEXPECTED",
          "Akun dibuat tetapi peran gagal diberikan. Hubungi pengembang.",
          assignmentError.message,
        );
      }

      return userId;
    },
  );

  return { profileId, temporaryPassword };
}

export async function grantRole(
  actorId: string,
  organizationId: string,
  profileId: string,
  role: "student" | "lecturer" | "admin",
): Promise<void> {
  await withAuditedAdmin(
    {
      actorId,
      action: "role.grant",
      subjectTable: "role_assignments",
      subjectId: profileId,
    },
    async (admin) => {
      const { data: roleRow } = await admin
        .from("roles")
        .select("id")
        .eq("key", role)
        .maybeSingle();

      if (!roleRow) throw new AppError("UNEXPECTED", "Peran tidak ditemukan.");

      const { data: existing } = await admin
        .from("role_assignments")
        .select("id")
        .eq("profile_id", profileId)
        .eq("role_id", roleRow.id)
        .is("revoked_at", null)
        .maybeSingle();

      if (existing) return;

      const { error } = await admin.from("role_assignments").insert({
        profile_id: profileId,
        role_id: roleRow.id,
        organization_id: organizationId,
        granted_by: actorId,
      });

      if (error) {
        throw new AppError(
          "UNEXPECTED",
          "Peran gagal diberikan.",
          error.message,
        );
      }
    },
  );
}

export type DeleteStudentResult = "deleted" | "deactivated";

/**
 * Menghapus akun mahasiswa. Jika akun sudah memiliki data yang dilindungi
 * (riwayat belajar/riset append-only), penghapusan ditolak basis data; akun
 * kemudian dinonaktifkan: login diblokir dan peran dicabut, data tetap utuh.
 */
export async function deleteStudentAccount(
  actorId: string,
  organizationId: string,
  profileId: string,
): Promise<DeleteStudentResult> {
  return withAuditedAdmin(
    {
      actorId,
      action: "account.delete_student",
      subjectTable: "profiles",
      subjectId: profileId,
    },
    async (admin) => {
      const { data: profile } = await admin
        .from("profiles")
        .select("id, organization_id, role_assignments!profile_id(revoked_at, roles(key))")
        .eq("id", profileId)
        .maybeSingle();

      if (!profile || profile.organization_id !== organizationId) {
        throw new AppError("NOT_FOUND", "Pengguna tidak ditemukan.");
      }

      const assignments = (profile.role_assignments ?? []) as unknown as {
        revoked_at: string | null;
        roles: { key: string } | null;
      }[];
      const keys = assignments.map((a) => a.roles?.key);
      const activeKeys = assignments
        .filter((a) => a.revoked_at === null)
        .map((a) => a.roles?.key);
      if (activeKeys.includes("admin") || activeKeys.includes("lecturer")) {
        throw new AppError(
          "AUTHORIZATION",
          "Hanya akun mahasiswa yang dapat dihapus dari sini.",
        );
      }
      if (!keys.includes("student")) {
        throw new AppError("AUTHORIZATION", "Akun ini bukan akun mahasiswa.");
      }

      const { error: deleteError } =
        await admin.auth.admin.deleteUser(profileId);
      if (!deleteError) return "deleted";

      const { error: banError } = await admin.auth.admin.updateUserById(
        profileId,
        { ban_duration: "876000h" },
      );
      if (banError) {
        throw new AppError(
          "UNEXPECTED",
          "Akun gagal dihapus maupun dinonaktifkan.",
          `${deleteError.message}; ${banError.message}`,
        );
      }
      await admin.from("profiles").update({ is_active: false }).eq("id", profileId);
      await admin
        .from("role_assignments")
        .update({ revoked_at: new Date().toISOString(), revoked_by: actorId })
        .eq("profile_id", profileId)
        .is("revoked_at", null);
      return "deactivated";
    },
  );
}

/** Pencabutan peran mengisi revoked_at, bukan menghapus baris (jejak tetap ada). */
export async function revokeRole(
  actorId: string,
  profileId: string,
  role: "student" | "lecturer" | "admin",
): Promise<void> {
  await withAuditedAdmin(
    {
      actorId,
      action: "role.revoke",
      subjectTable: "role_assignments",
      subjectId: profileId,
    },
    async (admin) => {
      const { data: roleRow } = await admin
        .from("roles")
        .select("id")
        .eq("key", role)
        .maybeSingle();

      if (!roleRow) throw new AppError("UNEXPECTED", "Peran tidak ditemukan.");

      const { error } = await admin
        .from("role_assignments")
        .update({ revoked_at: new Date().toISOString(), revoked_by: actorId })
        .eq("profile_id", profileId)
        .eq("role_id", roleRow.id)
        .is("revoked_at", null);

      if (error) {
        throw new AppError("UNEXPECTED", "Peran gagal dicabut.", error.message);
      }
    },
  );
}
