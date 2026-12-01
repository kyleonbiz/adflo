// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
import { CheckoutPanel } from "@/components/checkout-panel";
import { AuthForm } from "@/components/auth/auth-form";

describe("agreeing to the terms", () => {
  it("sign-up says creating an account means agreeing to the Terms and acknowledging the Privacy Policy, with links", () => {
    render(<AuthForm mode="signup" demo />);
    const note = screen.getByTestId("signup-terms");
    expect(note).toHaveTextContent("By creating an account you agree to the Terms of Service");
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  });

  it("signing in does not repeat it", () => {
    render(<AuthForm mode="login" demo />);
    expect(screen.queryByTestId("signup-terms")).toBeNull();
  });

  it("checkout says subscribing means agreeing to the Terms and the Subscription & Billing Terms", () => {
    render(<CheckoutPanel expired={false} />);
    expect(screen.getByTestId("checkout-terms")).toHaveTextContent("By subscribing you agree");
    expect(screen.getByRole("link", { name: "Subscription & Billing Terms" })).toHaveAttribute("href", "/terms/subscription-billing");
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
  });
});
