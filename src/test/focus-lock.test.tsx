/** @format */
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { FocusLock } from "@/features/research/components/focus-lock";

describe("FocusLock", () => {
  it("hides questions until started and locks them after leaving the window", async () => {
    render(<FocusLock><label>Jawaban<textarea /></label></FocusLock>);
    expect(screen.queryByLabelText("Jawaban")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Mulai mengerjakan" }));
    expect(screen.getByLabelText("Jawaban")).toBeVisible();

    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    expect(screen.getByRole("alertdialog", { name: "Isian dikunci" })).toBeVisible();
    expect(screen.getByText(/keluar dari halaman 1 kali/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Kembali mengerjakan" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByLabelText("Jawaban")).toBeVisible();
  });

  it("blocks paste and context menu while working", async () => {
    render(<FocusLock><textarea aria-label="Jawaban" /></FocusLock>);
    await userEvent.click(screen.getByRole("button", { name: "Mulai mengerjakan" }));
    const answer = screen.getByLabelText("Jawaban");
    expect(fireEvent.paste(answer)).toBe(false);
    expect(fireEvent.contextMenu(answer)).toBe(false);
  });

  it("renders children directly when inactive", () => {
    render(<FocusLock active={false}><p>Selesai</p></FocusLock>);
    expect(screen.getByText("Selesai")).toBeVisible();
  });
});
