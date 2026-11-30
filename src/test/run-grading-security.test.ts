/** @format */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/lib/permissions/roles";

const mocks = vi.hoisted(() => ({ user: vi.fn(), client: vi.fn(), admin: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
vi.mock("@/lib/supabase/admin", () => ({ withAuditedAdmin: mocks.admin }));

import { autoAssessAttempts, autoAssessAttemptsDetailed, GRADING_BATCH_LIMIT } from "@/server/assessment/auto-assess";
import { autoGradeExam, autoGradeExamDetailed, runClassGrading } from "@/server/exams/auto-grade";

// Synthetic fixtures only. Neither a Supabase client nor an HTTP connection is created.
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const LECTURER = uuid(1), STUDENT = uuid(2), OTHER = uuid(3), CLASS = uuid(4), EXAM = uuid(5);
const BASELINE = uuid(6), ATTEMPT = uuid(7), ACTIVITY = uuid(8), QUESTION = uuid(9), ORG = uuid(10);
type Row = Record<string, unknown>;
type Filter = { op: string; column: string; value: unknown };
type Call = { client: "session" | "admin"; table: string; op: string; filters: Filter[]; limit: number; columns: string; payload?: Row };
type Reply = { data: unknown; error: { message: string; code?: string } | null; count?: number | null };
const db: Record<string, Row[]> = {};
const calls: Call[] = [];
let intercept: (call: Call) => Reply | void;
let user: CurrentUser;

function valuesAt(value: unknown, path: string[]): unknown[] {
  if (!path.length) return [value];
  if (Array.isArray(value)) return value.flatMap((v) => valuesAt(v, path));
  if (!value || typeof value !== "object" || !(path[0]! in value)) return [];
  return valuesAt((value as Row)[path[0]!], path.slice(1));
}

function matches(row: Row, filters: Filter[]) {
  return filters.every(({ op, column, value }) => valuesAt(row, column.split(".")).some((actual) => {
    if (op === "in") return (value as unknown[]).includes(actual);
    if (op === "not") return actual !== null && actual !== undefined;
    if (op === "gt") return String(actual) > String(value);
    if (value === "{}") return JSON.stringify(actual) === "{}";
    return actual === value;
  }));
}

function client(kind: "session" | "admin") {
  return {
    from(table: string) {
      const call: Call = { client: kind, table, op: "select", filters: [], limit: Infinity, columns: "" };
      let single = false, sorted = false, exact = false;
      const chain = {
        select(columns: string, options?: { count?: string }) { call.columns = columns; exact = options?.count === "exact"; return chain; },
        eq(column: string, value: unknown) { call.filters.push({ op: "eq", column, value }); return chain; },
        is(column: string, value: unknown) { call.filters.push({ op: "is", column, value }); return chain; },
        not(column: string, _operator: string, value: unknown) { call.filters.push({ op: "not", column, value }); return chain; },
        in(column: string, value: unknown[]) { call.filters.push({ op: "in", column, value }); return chain; },
        gt(column: string, value: unknown) { call.filters.push({ op: "gt", column, value }); return chain; },
        order() { sorted = true; return chain; },
        limit(limit: number) { call.limit = limit; return chain; },
        maybeSingle() { single = true; return chain; },
        insert(payload: Row) { call.op = "insert"; call.payload = payload; return chain; },
        update(payload: Row) { call.op = "update"; call.payload = payload; return chain; },
        then(resolve: (reply: Reply) => unknown) {
          calls.push(call);
          const override = intercept(call);
          if (override) return resolve(override);
          if (call.op === "insert") {
            if ((db[table] ?? []).some((r) => r.id === call.payload!.id)) return resolve({ data: null, error: { code: "23505", message: "duplicate" } });
            (db[table] ??= []).push(structuredClone(call.payload!));
            return resolve({ data: [{ id: call.payload!.id }], error: null });
          }
          let rows = (db[table] ?? []).filter((row) => matches(row, call.filters));
          const count = rows.length;
          if (sorted) rows = rows.toSorted((a, b) => String(a.id).localeCompare(String(b.id)));
          rows = rows.slice(0, call.limit);
          if (call.op === "update") rows.forEach((row) => Object.assign(row, call.payload));
          return resolve({ data: structuredClone(single ? rows[0] ?? null : rows), error: null, count: exact ? count : null });
        },
      };
      return chain;
    },
  };
}

function classRow(id = CLASS, lecturer = LECTURER, organization = ORG): Row {
  return { id, deleted_at: null, courses: { organization_id: organization }, class_lecturers: [{ lecturer_id: lecturer }], enrollments: [{ student_id: STUDENT, status: "active" }] };
}
function baseline(id = BASELINE, cls = db.classes![0]!): Row {
  return {
    id, activity_id: ACTIVITY, student_id: STUDENT, is_baseline: true, submitted_at: "2026-11-01T00:00:00Z",
    content: "Contoh sintetis: bukti perlu dibandingkan dengan sumber lain sebelum menarik kesimpulan.",
    activities: { prompt: "Analisis bukti dan jelaskan kesimpulan.", rubric_id: null, mastery_threshold: 70, rubrics: null,
      learning_stages: { stage_key: "analysis", learning_units: { modules: { class_id: cls.id, classes: cls } } } },
  };
}
function examRow(id = EXAM, cls = db.classes![0]!): Row { return { id, class_id: cls.id, classes: cls }; }
function attempt(id = ATTEMPT, exam = db.exams![0]!): Row {
  return { id, exam_id: exam.id, student_id: STUDENT, submitted_at: "2026-11-01T00:00:00Z", answers: { [QUESTION]: "Jawaban sintetis dengan alasan dan contoh bukti." },
    essay_scores: {}, essay_feedback: {}, graded_by: null, graded_at: null, updated_at: "2026-11-01T00:00:00Z", exams: exam };
}
function question(examId = EXAM, id = QUESTION): Row {
  return { id, exam_id: examId, kind: "uraian", prompt: "Analisis bukti dan jelaskan kesimpulan.", points: 10, exam_answer_keys: { guidance: "Jelaskan alasan berdasarkan bukti." } };
}
function asStudent() { user = { ...user, id: STUDENT, roles: ["student"] }; }
function writes() { return calls.filter((c) => c.op !== "select"); }
function fail(table: string, op = "select", kind?: "session" | "admin") {
  intercept = (call) => call.table === table && call.op === op && (!kind || kind === call.client)
    ? { data: null, error: { message: "synthetic failure" } } : undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(db)) delete db[key];
  calls.length = 0; intercept = () => undefined;
  user = { id: LECTURER, roles: ["lecturer"], organizationId: ORG, mustChangePassword: false, email: "synthetic@example.invalid", fullName: "Synthetic", identifier: "test" };
  db.classes = [classRow()]; db.exams = [examRow()]; db.attempts = [baseline()];
  db.exam_attempts = [attempt()]; db.exam_questions = [question()]; db.mastery_results = [];
  mocks.user.mockImplementation(async () => user);
  mocks.client.mockImplementation(async () => client("session"));
  mocks.admin.mockImplementation(async (_context, operation) => operation(client("admin")));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network is prohibited in grader tests"); }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("session-derived grading authorization", () => {
  it("rejects anonymous sessions before any client", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await autoAssessAttemptsDetailed(LECTURER, {})).error).toBe("unauthenticated");
    expect((await autoGradeExamDetailed(EXAM, LECTURER)).error).toBe("unauthenticated");
    expect((await runClassGrading(CLASS)).assessment.error).toBe("unauthenticated");
    expect(mocks.client).not.toHaveBeenCalled(); expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("rejects a forged actor before service role even when a valid session exists", async () => {
    expect((await autoAssessAttemptsDetailed(OTHER, {})).error).toBe("forbidden");
    expect((await autoGradeExamDetailed(EXAM, OTHER)).error).toBe("forbidden");
    expect(mocks.client).not.toHaveBeenCalled(); expect(mocks.admin).not.toHaveBeenCalled();
  });
  it.each([{ roles: ["admin"] }, { roles: [] }] as { roles: CurrentUser["roles"] }[])("does not give unsupported roles an admin bypass (%j)", async ({ roles }) => {
    user.roles = roles;
    expect((await autoAssessAttemptsDetailed(LECTURER, {})).error).toBe("forbidden");
    expect((await autoGradeExamDetailed(EXAM, LECTURER)).error).toBe("forbidden");
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("scopes filter={} to assigned classes and the session organization", async () => {
    const unrelated = classRow(uuid(21), OTHER);
    const otherTenant = classRow(uuid(22), LECTURER, uuid(23));
    db.attempts!.push(baseline(uuid(24), unrelated), baseline(uuid(25), otherTenant));
    expect(await autoAssessAttemptsDetailed(LECTURER, {})).toMatchObject({ ok: true, examined: 1, graded: 1 });
    expect(db.mastery_results!.map((r) => r.id)).toEqual([BASELINE]);
    expect(mocks.admin).toHaveBeenCalledWith(expect.objectContaining({ actorId: LECTURER }), expect.any(Function));
    const read = calls.find((c) => c.table === "attempts")!;
    expect(read.client).toBe("session");
    expect(read.columns).toContain("class_lecturers!inner");
    expect(read.filters).toContainEqual(expect.objectContaining({ column: "activities.learning_stages.learning_units.modules.classes.class_lecturers.lecturer_id", value: LECTURER }));
  });
  it.each(["unassigned", "tenant"])("denies explicit class/exam scope when %s, including admin+lecturer", async (reason) => {
    user.roles = ["admin", "lecturer"];
    if (reason === "unassigned") db.classes![0]!.class_lecturers = [{ lecturer_id: OTHER }];
    else db.classes![0]!.courses = { organization_id: uuid(40) };
    expect((await autoAssessAttemptsDetailed(LECTURER, { classId: CLASS })).error).toBe("forbidden");
    expect((await autoGradeExamDetailed(EXAM, LECTURER)).error).toBe("forbidden");
    expect((await runClassGrading(CLASS)).exams).toBeNull();
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("rejects student batch calls and class runner before service role", async () => {
    asStudent();
    for (const filter of [{}, { classId: CLASS }]) expect((await autoAssessAttemptsDetailed(STUDENT, filter)).error).toBe("forbidden");
    expect((await autoGradeExamDetailed(EXAM, STUDENT)).error).toBe("forbidden");
    expect((await runClassGrading(CLASS)).assessment.error).toBe("forbidden");
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("allows only the authenticated student's specific submitted baseline and exam attempt", async () => {
    asStudent();
    db.attempts!.push({ ...baseline(uuid(31)), student_id: OTHER });
    db.exam_attempts!.push({ ...attempt(uuid(32)), student_id: OTHER });
    expect((await autoAssessAttemptsDetailed(STUDENT, { attemptId: BASELINE })).graded).toBe(1);
    expect((await autoGradeExamDetailed(EXAM, STUDENT, ATTEMPT)).graded).toBe(1);
    for (const table of ["attempts", "exam_attempts"]) {
      expect(calls.find((c) => c.client === "session" && c.table === table)!.filters).toContainEqual({ op: "eq", column: "student_id", value: STUDENT });
    }
    expect(writes()).toHaveLength(2);
  });
  it.each(["foreign-owner", "unsubmitted", "inactive-enrollment", "wrong-exam", "non-baseline"])("denies a student's %s attempt before service role", async (reason) => {
    asStudent();
    if (reason === "foreign-owner") { db.attempts![0]!.student_id = OTHER; db.exam_attempts![0]!.student_id = OTHER; }
    if (reason === "unsubmitted") { db.attempts![0]!.submitted_at = null; db.exam_attempts![0]!.submitted_at = null; }
    if (reason === "inactive-enrollment") db.classes![0]!.enrollments = [{ student_id: STUDENT, status: "inactive" }];
    if (reason === "wrong-exam") db.exam_attempts![0]!.exam_id = uuid(77);
    if (reason === "non-baseline") db.attempts![0]!.is_baseline = false;
    if (reason !== "wrong-exam") expect((await autoAssessAttemptsDetailed(STUDENT, { attemptId: BASELINE })).error).toBe("forbidden");
    if (reason !== "non-baseline") expect((await autoGradeExamDetailed(EXAM, STUDENT, ATTEMPT)).error).toBe("forbidden");
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("validates filters and all class-run cursors before writes", async () => {
    expect((await autoAssessAttemptsDetailed(LECTURER, { classId: "" })).error).toBe("invalid_request");
    expect((await autoAssessAttemptsDetailed(LECTURER, { attemptId: BASELINE, afterAttemptId: BASELINE })).error).toBe("invalid_request");
    expect((await autoGradeExamDetailed("", LECTURER)).error).toBe("invalid_request");
    expect((await runClassGrading(undefined as unknown as string)).assessment.error).toBe("invalid_request");
    expect((await runClassGrading(CLASS, { examAfterAttemptId: "bad" })).assessment.error).toBe("invalid_request");
    expect(mocks.admin).not.toHaveBeenCalled();
  });
});

describe("preserving decisions and counting confirmed writes", () => {
  it.each(["lecturer", "system"])("preserves existing %s mastery decisions, even non-final/null scores", async (kind) => {
    db.mastery_results = [{ id: uuid(50), activity_id: ACTIVITY, student_id: STUDENT, evaluator_kind: kind, is_final: false, score: null }];
    expect(await autoAssessAttemptsDetailed(LECTURER, {})).toMatchObject({ ok: true, graded: 0, skipped: 1 });
    expect(writes()).toEqual([]);
  });
  it("rechecks a lecturer decision arriving during calculation", async () => {
    let reads = 0;
    intercept = (c) => {
      if (c.table === "mastery_results" && c.op === "select" && ++reads === 2) db.mastery_results!.push({ id: uuid(51), activity_id: ACTIVITY, student_id: STUDENT });
    };
    expect(await autoAssessAttemptsDetailed(LECTURER, {})).toMatchObject({ ok: true, graded: 0, skipped: 1 });
    expect(writes()).toEqual([]);
  });
  it("is retry-safe and retains the existing numeric API", async () => {
    expect(await autoAssessAttempts(LECTURER, {})).toBe(1);
    expect(await autoAssessAttempts(LECTURER, {})).toBe(0);
    expect(await autoGradeExam(EXAM, LECTURER)).toBe(1);
    expect(await autoGradeExam(EXAM, LECTURER)).toBe(0);
    expect(db.mastery_results).toHaveLength(1);
    expect(db.mastery_results![0]!.id).toBe(BASELINE);
    expect(db.exam_attempts![0]!.essay_feedback).toMatchObject({ [QUESTION]: expect.stringContaining("Estimasi heuristik; bukan AI terlatih.") });
  });
  it("can confirm only one mastery estimate when two runs race", async () => {
    const results = await Promise.all([autoAssessAttemptsDetailed(LECTURER, {}), autoAssessAttemptsDetailed(LECTURER, {})]);
    expect(results.reduce((n, r) => n + r.graded, 0)).toBe(1);
    expect(db.mastery_results).toHaveLength(1);
    expect(db.mastery_results![0]!.id).toBe(BASELINE);
  });
  it.each([
    { graded_by: "dosen" }, { graded_by: "agen" }, { graded_at: "2026-11-02" },
    { essay_scores: { [QUESTION]: 0 } }, { essay_feedback: { [QUESTION]: "Lecturer draft" } },
  ])("preserves existing exam grading state %j", async (state) => {
    Object.assign(db.exam_attempts![0]!, state);
    expect(await autoGradeExamDetailed(EXAM, LECTURER, ATTEMPT)).toMatchObject({ ok: true, graded: 0, skipped: 1 });
    expect(mocks.admin).not.toHaveBeenCalled(); expect(writes()).toEqual([]);
  });
  it("does not overwrite a concurrent lecturer score or count a zero-row update", async () => {
    intercept = (c) => { if (c.op === "update") Object.assign(db.exam_attempts![0]!, { essay_scores: { [QUESTION]: 9 }, graded_by: "dosen" }); };
    expect(await autoGradeExamDetailed(EXAM, LECTURER)).toMatchObject({ ok: true, graded: 0, skipped: 1 });
    expect(db.exam_attempts![0]!.essay_scores).toEqual({ [QUESTION]: 9 });
    expect(writes()[0]!.filters).toEqual(expect.arrayContaining([
      { op: "is", column: "graded_by", value: null }, { op: "is", column: "graded_at", value: null },
      { op: "eq", column: "essay_scores", value: "{}" }, { op: "eq", column: "essay_feedback", value: "{}" },
      { op: "eq", column: "updated_at", value: "2026-11-01T00:00:00Z" },
    ]));
  });
  it("also preserves a concurrent unmarked partial score", async () => {
    intercept = (c) => { if (c.op === "update") db.exam_attempts![0]!.essay_scores = { [QUESTION]: 0 }; };
    expect((await autoGradeExamDetailed(EXAM, LECTURER)).graded).toBe(0);
    expect(db.exam_attempts![0]!.essay_scores).toEqual({ [QUESTION]: 0 });
  });
});

describe("fail-closed database and grading errors", () => {
  it.each(["classes", "attempts", "mastery_results"])("does not insert after %s read failure", async (table) => {
    fail(table);
    expect(await autoAssessAttemptsDetailed(LECTURER, { classId: CLASS })).toMatchObject({ ok: false, error: "read_failed", graded: 0 });
    expect(writes()).toEqual([]);
  });
  it.each(["exams", "exam_attempts", "exam_questions"])("does not write empty grades after %s read failure", async (table) => {
    fail(table);
    expect(await autoGradeExamDetailed(EXAM, LECTURER)).toMatchObject({ ok: false, error: "read_failed", graded: 0 });
    expect(writes()).toEqual([]);
  });
  it("fails closed on a truncated answer-key query", async () => {
    intercept = (c) => c.table === "exam_questions" ? { data: [question()], error: null, count: 2 } : undefined;
    expect((await autoGradeExamDetailed(EXAM, LECTURER)).error).toBe("read_failed");
    expect(writes()).toEqual([]);
  });
  it("does not mark objective-only exams as essay-graded", async () => {
    db.exam_questions = [];
    expect(await autoGradeExamDetailed(EXAM, LECTURER)).toMatchObject({ ok: true, graded: 0, skipped: 1 });
    expect(writes()).toEqual([]);
  });
  it.each(["missing-key", "bad-points", "bad-answers"])("rejects %s without writing", async (reason) => {
    if (reason === "missing-key") db.exam_questions![0]!.exam_answer_keys = null;
    if (reason === "bad-points") db.exam_questions![0]!.points = "not a number";
    if (reason === "bad-answers") db.exam_attempts![0]!.answers = null;
    expect((await autoGradeExamDetailed(EXAM, LECTURER)).error).toBe("invalid_grading_data");
    expect(writes()).toEqual([]);
  });
  it("does not silently replace an unreadable rubric with generic grading", async () => {
    (db.attempts![0]!.activities as Row).rubric_id = uuid(60);
    expect((await autoAssessAttemptsDetailed(LECTURER, {})).error).toBe("invalid_grading_data");
    expect(writes()).toEqual([]);
  });
  it("reports mastery insertion errors and no confirmed success", async () => {
    fail("mastery_results", "insert");
    expect(await autoAssessAttemptsDetailed(LECTURER, {})).toMatchObject({ ok: false, graded: 0, error: "write_failed", hasMore: true, nextCursor: null });
    expect(await autoAssessAttempts(LECTURER, {})).toBe(0);
  });
  it("retains confirmed partial mastery counts if a later insert fails", async () => {
    const second = uuid(80);
    db.attempts!.push({ ...baseline(second), activity_id: uuid(81) });
    intercept = (c) => c.op === "insert" && c.payload?.id === second ? { data: null, error: { message: "write failure" } } : undefined;
    expect(await autoAssessAttemptsDetailed(LECTURER, {})).toMatchObject({ ok: false, graded: 1, examined: 2, error: "write_failed", hasMore: true, nextCursor: BASELINE });
  });
  it("retains confirmed partial counts and a safe retry cursor after exam update failure", async () => {
    const second = uuid(80);
    db.exam_attempts!.push(attempt(second));
    intercept = (c) => c.op === "update" && c.filters.some((f) => f.column === "id" && f.value === second) ? { data: null, error: { message: "write failure" } } : undefined;
    expect(await autoGradeExamDetailed(EXAM, LECTURER)).toMatchObject({ ok: false, graded: 1, skipped: 0, examined: 2, error: "write_failed", hasMore: true, nextCursor: ATTEMPT });
  });
  it("does not assume success when RETURNING is absent", async () => {
    intercept = (c) => c.op !== "select" ? { data: null, error: null } : undefined;
    expect((await autoAssessAttemptsDetailed(LECTURER, {})).error).toBe("write_failed");
    expect((await autoGradeExamDetailed(EXAM, LECTURER)).error).toBe("write_failed");
  });
});

describe("bounded class runs and continuation", () => {
  it("preserves input cursors on empty pages and failures rather than restarting a batch", async () => {
    const cursor = uuid(999);
    const result = await runClassGrading(CLASS, { assessmentAfterAttemptId: cursor, examAfterAttemptId: cursor });
    expect(result.assessment).toMatchObject({ ok: true, examined: 0, nextCursor: cursor });
    expect(result.exams).toMatchObject({ ok: true, examined: 0, nextCursor: cursor });
    fail("attempts");
    expect(await autoAssessAttemptsDetailed(LECTURER, { classId: CLASS, afterAttemptId: cursor })).toMatchObject({ ok: false, error: "read_failed", nextCursor: cursor });
    expect(writes()).toEqual([]);
  });
  it("caps the combined class run at 100 attempts across multiple exams", async () => {
    db.attempts = Array.from({ length: 65 }, (_, n) => ({ ...baseline(uuid(100 + n)), activity_id: uuid(1000 + n) }));
    db.exams!.push(examRow(uuid(81)));
    db.exam_questions!.push(question(uuid(81), uuid(82)));
    db.exam_attempts = Array.from({ length: 65 }, (_, n) => attempt(uuid(200 + n), db.exams![n % 2]!));
    const result = await runClassGrading(CLASS);
    expect(result.ok).toBe(true);
    expect(result.assessment).toMatchObject({ examined: 50, graded: 50, hasMore: true });
    expect(result.exams).toMatchObject({ examined: 50, graded: 50, hasMore: true });
    expect(writes()).toHaveLength(100);
    expect(calls.filter((c) => c.client === "session" && ["attempts", "exam_attempts"].includes(c.table)).every((c) => c.limit === GRADING_BATCH_LIMIT)).toBe(true);
    const next = await runClassGrading(CLASS, { assessmentAfterAttemptId: result.assessment.nextCursor!, examAfterAttemptId: result.exams!.nextCursor! });
    expect(next.assessment).toMatchObject({ graded: 15, examined: 15, hasMore: false });
    expect(next.exams).toMatchObject({ graded: 15, examined: 15, hasMore: false });
  });
  it("advances past already-decided baselines without an unbounded scan", async () => {
    db.attempts = Array.from({ length: 51 }, (_, n) => ({ ...baseline(uuid(100 + n)), activity_id: uuid(1000 + n) }));
    db.mastery_results = db.attempts.slice(0, 50).map((a) => ({ id: uuid(2000 + Number(String(a.id).slice(-3))), activity_id: a.activity_id, student_id: STUDENT }));
    const first = await autoAssessAttemptsDetailed(LECTURER, { classId: CLASS });
    expect(first).toMatchObject({ examined: 50, skipped: 50, graded: 0, hasMore: true });
    expect(await autoAssessAttemptsDetailed(LECTURER, { classId: CLASS, afterAttemptId: first.nextCursor! })).toMatchObject({ examined: 1, graded: 1 });
  });
  it("does not start the exam batch after a failed mastery batch", async () => {
    fail("mastery_results");
    expect(await runClassGrading(CLASS)).toMatchObject({ ok: false, assessment: { error: "read_failed" }, exams: null });
    expect(calls.some((c) => c.table === "exam_questions")).toBe(false);
  });
  it("keeps a class run restricted even if another assigned class has pending work", async () => {
    const cls = classRow(uuid(301)); db.classes!.push(cls);
    const exam = examRow(uuid(302), cls); db.exams!.push(exam);
    db.attempts!.push(baseline(uuid(303), cls)); db.exam_attempts!.push(attempt(uuid(304), exam));
    const result = await runClassGrading(CLASS);
    expect(result.assessment.graded).toBe(1); expect(result.exams!.graded).toBe(1);
    expect(writes()).toHaveLength(2);
  });
});