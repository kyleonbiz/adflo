// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
import { CheckoutPanel } from "@/components/checkout-panel";
import { AuthForm } from "@/components/auth/auth-form";

describe("agreeing to the terms", () => {
  it("sign-up has an unticked box to agree to the Terms, Billing Terms and Acceptable Use Policy and to confirm reading the Privacy Policy, with links", () => {
    render(<AuthForm mode="signup" demo />);
    const box = screen.getByRole("checkbox");
    expect(box).not.toBeChecked();
    expect(screen.getByTestId("signup-terms")).toHaveTextContent("I agree to the Terms of Service");
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: /Subscription & Billing Terms/ })).toHaveAttribute("href", "/terms/subscription-billing");
    expect(screen.getByRole("link", { name: "Acceptable Use Policy" })).toHaveAttribute("href", "/terms/acceptable-use");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  });

  it("an account is not created until the box is ticked, and the sign-up carries the agreement", async () => {
    const signUp = vi.fn(async () => ({ data: { user: { identities: [{}] }, session: null }, error: null }));
    vi.doMock("@/lib/supabase/browser", () => ({ createBrowserSupabase: () => ({ auth: { signUp } }) }));
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    render(<AuthForm mode="signup" />);
    await user.type(screen.getByPlaceholderText("Full name"), "Kim Builder");
    await user.type(screen.getByPlaceholderText("Email"), "kim@builder.test");
    await user.type(screen.getByPlaceholderText("Password"), "a-long-password-1");
    await user.click(screen.getByRole("button", { name: /create account/i }));
    expect(await screen.findByText(/Tick the box to agree/)).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /create account/i }));
    await vi.waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    expect((signUp.mock.calls[0] as unknown as [{ options: { data: Record<string, unknown> } }])[0].options.data).toMatchObject({ full_name: "Kim Builder", terms_accepted: true });
    vi.doUnmock("@/lib/supabase/browser");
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
