/** @format */
// @vitest-environment node
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(), classDetail: vi.fn(), exam: vi.fn(), questions: vi.fn(), attempts: vi.fn(),
  materials: vi.fn(), events: vi.fn(), grade: vi.fn(), gradeDetailed: vi.fn(), runClass: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("next/link", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/features/classes/components/class-shell", () => ({ ClassShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/features/exams/components/exam-editor", () => ({
  AddQuestionForm: () => null, CloseExpiredButton: () => null, DeleteQuestionButton: () => null,
  EssayGradeForm: () => null, ExamStatusButton: () => null, GenerateQuestionsForm: () => null,
}));
vi.mock("@/features/exams/components/exam-settings-form", () => ({ ExamSettingsForm: () => null, LocalDateTime: () => null }));
vi.mock("@/lib/supabase/auth", () => ({ requireLecturerOfClass: mocks.authorize }));
vi.mock("@/server/repositories/classes", () => ({ getClassDetail: mocks.classDetail }));
vi.mock("@/server/repositories/exams", () => ({
  getExam: mocks.exam, listExamQuestionsWithKeys: mocks.questions, listExamAttempts: mocks.attempts,
  listExtractedMaterials: mocks.materials, countViolationsByKind: mocks.events,
}));
vi.mock("@/server/exams/auto-grade", () => ({
  autoGradeExam: mocks.grade, autoGradeExamDetailed: mocks.gradeDetailed, runClassGrading: mocks.runClass,
}));

import LecturerExamDetailPage from "@/app/(protected)/app/lecturer/classes/[classId]/exams/[examId]/page";

const exam = {
  id: "synthetic-exam", classId: "synthetic-class", title: "Synthetic exam", kind: "ujian", status: "draft",
  opensAt: "2026-11-01T00:00:00Z", closesAt: "2026-11-02T00:00:00Z", durationMinutes: 60, penaltyMinutes: 2, instructions: "",
};
const renderPage = () => LecturerExamDetailPage({
  params: Promise.resolve({ classId: "synthetic-class", examId: "synthetic-exam" }), searchParams: Promise.resolve({}),
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue({ id: "synthetic-lecturer" });
  mocks.classDetail.mockResolvedValue({ id: "synthetic-class" });
  mocks.exam.mockResolvedValue(exam);
  mocks.questions.mockResolvedValue([]); mocks.attempts.mockResolvedValue([]);
  mocks.materials.mockResolvedValue([]); mocks.events.mockResolvedValue(new Map());
});

describe("lecturer exam GET safety", () => {
  it("rejects a mismatched exam/class before keys or attempts are loaded, without grading", async () => {
    mocks.exam.mockResolvedValue({ ...exam, classId: "another-assigned-class" });
    await expect(renderPage()).rejects.toThrow("NOT_FOUND");
    expect(mocks.questions).not.toHaveBeenCalled(); expect(mocks.attempts).not.toHaveBeenCalled();
    expect(mocks.grade).not.toHaveBeenCalled(); expect(mocks.gradeDetailed).not.toHaveBeenCalled(); expect(mocks.runClass).not.toHaveBeenCalled();
  });
  it("does not backfill on the first GET or repeated GETs", async () => {
    await renderPage(); await renderPage();
    expect(mocks.authorize).toHaveBeenCalledWith("synthetic-class");
    expect(mocks.attempts).toHaveBeenCalledTimes(2);
    expect(mocks.grade).not.toHaveBeenCalled(); expect(mocks.gradeDetailed).not.toHaveBeenCalled(); expect(mocks.runClass).not.toHaveBeenCalled();
  });
  it("checks class authorization before any repository access", async () => {
    mocks.authorize.mockRejectedValue(new Error("FORBIDDEN"));
    await expect(renderPage()).rejects.toThrow("FORBIDDEN");
    expect(mocks.classDetail).not.toHaveBeenCalled(); expect(mocks.exam).not.toHaveBeenCalled();
  });
  it.each(["class", "exam"])("does not proceed for a missing %s", async (missing) => {
    (missing === "class" ? mocks.classDetail : mocks.exam).mockResolvedValue(null);
    await expect(renderPage()).rejects.toThrow("NOT_FOUND");
    expect(mocks.questions).not.toHaveBeenCalled(); expect(mocks.grade).not.toHaveBeenCalled();
  });
  it("labels legacy agen results as heuristic estimates, not trained AI", async () => {
    mocks.questions.mockResolvedValue([{ id: "q", kind: "uraian", points: 5, position: 1, prompt: "Synthetic", guidance: "", options: [] }]);
    mocks.attempts.mockResolvedValue([{ id: "a", studentName: "Synthetic", studentIdentifier: "S", essayScores: { q: 1 }, essayFeedback: {}, answers: {}, submittedAt: "2026-11-01", gradedBy: "agen", violations: 0, objectiveScore: 0 }]);
    expect(renderToStaticMarkup(await renderPage())).toContain("estimasi heuristik (bukan AI terlatih)");
  });
});