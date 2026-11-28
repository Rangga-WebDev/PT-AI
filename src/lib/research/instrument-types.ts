/** @format */

import type { CtTestForm } from "@/content/instruments/critical-thinking-test";
import type { ValidationConclusion } from "@/content/instruments/expert-validation";
import type {
  InterviewKey,
  QuestionnaireKey,
} from "@/content/instruments/questionnaires";
import type { ItemMarking } from "@/lib/research/statistics";

/**
 * Bentuk JSON yang dikembalikan RPC `research_*`. Basis data adalah sumber
 * kebenaran; tipe ini hanya mencerminkan keluarannya untuk antarmuka.
 */

export type ResearchGroup = "experiment" | "control";
export type SessionKind = "ct_test" | "questionnaire";
export type SessionPurpose = "pretest" | "posttest";
export type SessionStatus = "scheduled" | "open" | "closed";
export type ProgressStatus = "not_started" | "in_progress" | "submitted";

export const GROUP_LABEL: Record<ResearchGroup, string> = {
  experiment: "Eksperimen",
  control: "Kontrol",
};

export const PURPOSE_LABEL: Record<SessionPurpose, string> = {
  pretest: "Pratest",
  posttest: "Pascates",
};

export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  scheduled: "Disiapkan",
  open: "Dibuka",
  closed: "Ditutup",
};

export interface ClassSessionView {
  id: string;
  kind: SessionKind;
  instrumentKey: QuestionnaireKey | null;
  form: CtTestForm | null;
  purpose: SessionPurpose | null;
  durationMinutes: number | null;
  status: SessionStatus;
  openedAt: string | null;
  closedAt: string | null;
  finalizedAt: string | null;
  assessmentId: string | null;
  students: { name: string; status: ProgressStatus }[];
  responseCount: number;
  itemAverages: Record<string, number> | null;
}

export interface ClassOverview {
  researchGroup: ResearchGroup | null;
  sessions: ClassSessionView[];
}

export interface StudentSessionView {
  id: string;
  kind: SessionKind;
  instrumentKey: QuestionnaireKey | null;
  form: CtTestForm | null;
  purpose: SessionPurpose | null;
  durationMinutes: number | null;
  status: SessionStatus;
  attempt: { deadlineAt: string; submittedAt: string | null } | null;
  responded: boolean;
}

export interface TestStartView {
  attemptId: string;
  form: CtTestForm;
  purpose: SessionPurpose;
  sessionStatus: SessionStatus;
  deadlineAt: string;
  serverNow: string;
  answers: Record<string, string>;
  submittedAt: string | null;
}

export interface AdminSessionView {
  id: string;
  classId: string;
  classCode: string;
  className: string;
  researchGroup: ResearchGroup | null;
  form: CtTestForm;
  purpose: SessionPurpose;
  status: SessionStatus;
  samplePercent: number | null;
  sampleDrawnAt: string | null;
  finalizedAt: string | null;
  attempts: number;
  sampled: number;
  raters: {
    slot: number;
    raterId: string;
    name: string;
    submitted: number;
  }[];
}

export interface AdminSessionsView {
  sessions: AdminSessionView[];
  lecturers: { id: string; name: string }[];
}

export interface ScoringPair {
  attemptId: string;
  sheetCode: string;
  rater1: Record<string, number> | null;
  rater2: Record<string, number> | null;
  total1: number | null;
  total2: number | null;
  resolutions: Record<string, { score: number; method: string; reason: string }> | null;
}

export interface ScoringDetail {
  id: string;
  form: CtTestForm;
  purpose: SessionPurpose;
  status: SessionStatus;
  sampleDrawnAt: string | null;
  finalizedAt: string | null;
  attempts: number;
  pairs: ScoringPair[];
}

export interface RaterQueueGroup {
  form: CtTestForm;
  purpose: SessionPurpose;
  slot: number;
  sheets: {
    attemptId: string;
    sheetCode: string;
    status: "todo" | "draft" | "submitted";
  }[];
}

export interface RaterSheetView {
  attemptId: string;
  sheetCode: string;
  form: CtTestForm;
  purpose: SessionPurpose;
  slot: number;
  answers: Record<string, string>;
  marking: Record<string, ItemMarking> | null;
  itemScores: Record<string, number> | null;
  notes: string | null;
  submittedAt: string | null;
}

export interface ValidationResponseView {
  sheet: string;
  scores: Record<string, number>;
  suggestion: string | null;
  conclusion: ValidationConclusion | null;
  submittedAt: string | null;
}

export interface ValidatorView {
  id: string;
  fullName: string;
  expertise: string;
  institution: string;
  sheets: string[];
  expiresAt: string;
  revokedAt?: string | null;
  createdAt?: string;
  responses: ValidationResponseView[];
}

export interface InterviewNoteView {
  id: string;
  classId: string;
  classCode: string;
  className: string;
  researchGroup: ResearchGroup | null;
  guideKey: InterviewKey;
  interviewee: string;
  answers: Record<string, string>;
  summary: string | null;
  interviewer: string;
  mine: boolean;
  createdAt: string;
  updatedAt: string;
}
