// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { onTabKeyDown } from "@/components/ui/tab-keys";

function Tabs({ select }: { select: (index: number) => void }) {
  return (
    <div role="tablist">
      {["One", "Two", "Three"].map((label, i) => (
        <button key={label} type="button" role="tab" tabIndex={i === 0 ? 0 : -1} onKeyDown={(e) => onTabKeyDown(e, select)}>
          {label}
        </button>
      ))}
    </div>
  );
}

describe("onTabKeyDown", () => {
  it("moves to the next and previous tab with the arrow keys, wrapping at the ends", () => {
    const select = vi.fn();
    render(<Tabs select={select} />);
    const one = screen.getByRole("tab", { name: "One" });
    fireEvent.keyDown(one, { key: "ArrowRight" });
    expect(select).toHaveBeenLastCalledWith(1);
    expect(screen.getByRole("tab", { name: "Two" })).toHaveFocus();
    fireEvent.keyDown(one, { key: "ArrowLeft" });
    expect(select).toHaveBeenLastCalledWith(2);
    expect(screen.getByRole("tab", { name: "Three" })).toHaveFocus();
  });

  it("jumps to the first and last tab with Home and End", () => {
    const select = vi.fn();
    render(<Tabs select={select} />);
    fireEvent.keyDown(screen.getByRole("tab", { name: "One" }), { key: "End" });
    expect(select).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(screen.getByRole("tab", { name: "Three" }), { key: "Home" });
    expect(select).toHaveBeenLastCalledWith(0);
  });

  it("ignores other keys", () => {
    const select = vi.fn();
    render(<Tabs select={select} />);
    fireEvent.keyDown(screen.getByRole("tab", { name: "One" }), { key: "Enter" });
    expect(select).not.toHaveBeenCalled();
  });
});
