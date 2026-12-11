// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SignaturePad } from "./SignaturePad";

// jsdom has no 2d canvas context; the component treats a missing context as "cannot draw".
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = (() =>
    null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function renderPad(value: string, onChange: (v: string) => void = vi.fn(), error?: string) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(createElement(SignaturePad, { label: "Nënshkrimi", value, onChange, error }));
  });
  return container;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  container = null;
  root = null;
});

describe("SignaturePad", () => {
  it("renders a labelled canvas and a Clear button", () => {
    const el = renderPad("");
    const canvas = el.querySelector("canvas");
    expect(canvas).not.toBeNull();
    const labelId = canvas!.getAttribute("aria-labelledby");
    expect(labelId).toBeTruthy();
    expect(el.querySelector(`#${labelId}`)?.textContent).toBe("Nënshkrimi");
    const clear = Array.from(el.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Pastro"),
    );
    expect(clear).toBeDefined();
    expect(clear!.tagName).toBe("BUTTON");
  });

  it("uses the shared error border token when an error is shown", () => {
    const el = renderPad("", vi.fn(), "Gabim");
    const wrap = el.querySelector("canvas")!.parentElement!;
    expect(wrap.className).toContain("border-feedback-error");
  });

  it("clear empties the value", () => {
    const onChange = vi.fn();
    const el = renderPad("data:image/jpeg;base64,/9j/4AAQSkZJRg==", onChange);
    const clear = Array.from(el.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Pastro"),
    )!;
    expect((clear as HTMLButtonElement).disabled).toBe(false);
    act(() => {
      clear.click();
    });
    expect(onChange).toHaveBeenCalledWith("");
  });
});
