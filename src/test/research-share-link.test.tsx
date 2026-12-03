/** @format */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ResearchShareLink } from "@/features/research/components/research-share-link";

const formId = "71000000-0000-4000-8000-000000000003";
const label = "Tautan uji";
const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const originalUrl = window.location.href;
const writeText = vi.fn<(value: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  window.history.replaceState({}, "", "/app/admin/research-recap?account=admin&access_token=secret&openSet=A#answers");
  document.cookie = "share_test_cookie=secret; path=/";
});

afterEach(() => {
  if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  else Reflect.deleteProperty(navigator, "clipboard");
  window.history.replaceState({}, "", originalUrl);
  document.cookie = "share_test_cookie=; Max-Age=0; path=/";
  vi.unstubAllGlobals();
});

describe("research share links", () => {
  it.each([
    { destination: { kind: "critical-thinking-test" } as const, path: "/app/student/critical-thinking-test" },
    { destination: { kind: "student-research-forms" } as const, path: "/app/student/research-forms" },
    { destination: { kind: "research-form", audience: "student", formId } as const, path: `/app/student/research-forms/${formId}` },
    { destination: { kind: "research-form", audience: "lecturer", formId } as const, path: `/app/lecturer/research-forms/${formId}` },
  ])("copies only the current origin and fixed $path route", async ({ destination, path }) => {
    render(<ResearchShareLink label={label} destination={destination} />);
    const expected = `${window.location.origin}${path}`;
    expect(screen.getByRole("textbox", { name: label })).toHaveValue(expected);
    expect(screen.getByRole("textbox", { name: label })).toHaveAttribute("readonly");
    fireEvent.click(screen.getByRole("button", { name: `Salin tautan: ${label}` }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Tautan disalin."));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(expected);
    const url = new URL(writeText.mock.calls[0]![0]);
    expect(url.search).toBe(""); expect(url.hash).toBe("");
    expect(url.username).toBe(""); expect(url.password).toBe("");
  });

  it("encodes the form ID as a single path segment rather than query or fragment data", async () => {
    const unsafeId = "id/other?token=secret#answers";
    render(<ResearchShareLink label={label} destination={{ kind: "research-form", audience: "student", formId: unsafeId }} />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/app/student/research-forms/${encodeURIComponent(unsafeId)}`));
  });

  it.each(["denied", "unavailable"])("keeps a selectable, read-only manual fallback when clipboard is %s", async (mode) => {
    if (mode === "denied") writeText.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    else Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    render(<ResearchShareLink label={label} destination={{ kind: "critical-thinking-test" }} />);
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByText(/Penyalinan otomatis gagal/)).toBeVisible();
    const input = screen.getByRole("textbox", { name: label }) as HTMLInputElement;
    expect(input).toHaveValue(`${window.location.origin}/app/student/critical-thinking-test`);
    expect(input).toHaveAttribute("readonly"); expect(input).toHaveFocus();
    expect(input.selectionStart).toBe(0); expect(input.selectionEnd).toBe(input.value.length);
    expect(screen.getByRole("button")).toBeEnabled();
    expect(screen.queryByText("Tautan disalin.")).toBeNull();
  });

  it("announces success only after copying completes and allows retry after denial", async () => {
    let resolveCopy!: () => void;
    writeText.mockRejectedValueOnce(new Error("Denied"))
      .mockImplementationOnce(() => new Promise<void>((resolve) => { resolveCopy = resolve; }));
    render(<ResearchShareLink label={label} destination={{ kind: "student-research-forms" }} />);
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByText(/Penyalinan otomatis gagal/)).toBeVisible();
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toBeDisabled();
    expect(screen.queryByText("Tautan disalin.")).toBeNull();
    await act(async () => { resolveCopy(); });
    expect(screen.getByRole("status")).toHaveTextContent("Tautan disalin.");
    expect(screen.getByRole("button")).toBeEnabled();
  });

  it("renders relative URLs without window and hydrates without a mismatch before copying an absolute URL", async () => {
    const element = <ResearchShareLink label={label} destination={{ kind: "critical-thinking-test" }} />;
    let html: string;
    vi.stubGlobal("window", undefined);
    try { html = renderToString(element); }
    finally { vi.unstubAllGlobals(); }
    expect(html).toContain('value="/app/student/critical-thinking-test"');
    expect(html).not.toContain(window.location.origin);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => { root = hydrateRoot(container, element, { onRecoverableError }); });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(screen.getByRole("textbox")).toHaveValue(`${window.location.origin}/app/student/critical-thinking-test`);
      fireEvent.click(screen.getByRole("button"));
      await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/app/student/critical-thinking-test`));
    } finally {
      act(() => { root?.unmount(); });
      container.remove();
    }
  });
});