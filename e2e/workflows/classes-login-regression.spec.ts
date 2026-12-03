/** @format */

import { expect, test } from "../fixtures/workflows";

test("disposable lecturer can sign in after a class already exists", async ({ workflow }) => {
  const classId = await workflow.createClass();
  const page = await workflow.open("lecturer");
  await expect(page.getByRole("heading", { name: "Ringkasan pengajaran", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Buka kelas", exact: true }))
    .toHaveAttribute("href", `/app/lecturer/classes/${classId}`);
  await expect(page.getByRole("combobox", { name: "Kelas untuk agen", exact: true })).toHaveValue(classId);
});