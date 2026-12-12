/** @format */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OwnCtScores } from "@/features/research/components/own-ct-scores";

describe("OwnCtScores", () => {
  it("shows pretest and posttest grades with the provisional AI notice", () => {
    render(<OwnCtScores scores={[
      { sheetCode: "A-1", testSet: "A", rater: "Penilai bantu AI", total: 42, grade: 87.5 },
      { sheetCode: "B-1", testSet: "B", rater: "Penilai bantu AI", total: 36, grade: 75 },
    ]} />);
    expect(screen.getByText("Perangkat A — Pratest")).toBeVisible();
    expect(screen.getByText("87,5")).toBeVisible();
    expect(screen.getByText("skor 36/48")).toBeVisible();
    expect(screen.getByText(/Nilai sementara dari penilai bantu berbasis AI/)).toBeVisible();
  });

  it("omits the notice for human raters and renders nothing without scores", () => {
    const { container, rerender } = render(<OwnCtScores scores={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<OwnCtScores scores={[{ sheetCode: "A-1", testSet: "A", rater: "Dr. Penilai", total: 40, grade: 83.33 }]} />);
    expect(screen.queryByText(/Nilai sementara/)).toBeNull();
  });
});
