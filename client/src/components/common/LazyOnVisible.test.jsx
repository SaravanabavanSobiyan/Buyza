import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import LazyOnVisible from "./LazyOnVisible";

let observers;
let nativeObserver;

class FakeIntersectionObserver {
  constructor(callback, options) {
    this.callback = callback;
    this.options = options;
    this.disconnected = false;
    observers.push(this);
  }
  observe() {}
  disconnect() {
    this.disconnected = true;
  }
  trigger(isIntersecting) {
    this.callback([{ isIntersecting }]);
  }
}

const renderLazy = (props = {}, route = "/products/x") =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <LazyOnVisible {...props}>
        <p>product reviews</p>
      </LazyOnVisible>
    </MemoryRouter>,
  );

beforeEach(() => {
  observers = [];
  nativeObserver = globalThis.IntersectionObserver;
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});

afterEach(() => {
  cleanup();
  if (nativeObserver) vi.stubGlobal("IntersectionObserver", nativeObserver);
  else vi.stubGlobal("IntersectionObserver", undefined);
  vi.unstubAllGlobals();
});

describe("LazyOnVisible", () => {
  test("reserves space and waits until the observer intersects", () => {
    const { container } = renderLazy({ minHeight: 480 });
    expect(screen.queryByText("product reviews")).not.toBeInTheDocument();
    expect(container.firstChild.style.minHeight).toBe("480px");
    expect(observers[0].options.rootMargin).toBe("400px 0px");

    act(() => observers[0].trigger(true));
    expect(screen.getByText("product reviews")).toBeInTheDocument();
    expect(container.firstChild.style.minHeight).toBe("");
  });

  test("reveals content immediately for a matching fragment", () => {
    renderLazy({ revealOnHash: "reviews" }, "/products/x#reviews");
    expect(screen.getByText("product reviews")).toBeInTheDocument();
    expect(observers).toHaveLength(0);
  });

  test("renders immediately when IntersectionObserver is unavailable", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    renderLazy();
    expect(screen.getByText("product reviews")).toBeInTheDocument();
  });
});
