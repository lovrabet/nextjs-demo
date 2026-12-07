// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppShell } from "@/components/app-shell";
import { LoginForm } from "@/components/login-form";

const { replace, refresh } = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
  usePathname: () => "/overview",
  useSearchParams: () => new URLSearchParams("period=2026-10&compare=2026-09"),
}));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  refresh.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("login experience", () => {
  it("submits verified account and AK, then enters the business system", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ user: { username: "demo-user", credentialMode: "user-ak" } }), { status: 200, headers: { "content-type": "application/json" } }));
    render(<LoginForm />);

    expect(screen.getByRole("heading", { name: "Sign in to the operations system" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Account"), "demo-user");
    await user.type(screen.getByLabelText("User AK"), "ak-test-only-1234567890");
    await user.click(screen.getByRole("button", { name: "Verify and enter" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/overview"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ account: "demo-user", accessKey: "ak-test-only-1234567890" }),
    }));
  });

  it("shows the server mismatch error without navigating", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Account does not match User AK" } }), { status: 401, headers: { "content-type": "application/json" } }));
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Account"), "wrong");
    await user.type(screen.getByLabelText("User AK"), "ak-test-only-1234567890");
    await user.click(screen.getByRole("button", { name: "Verify and enter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Account does not match User AK");
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("business shell", () => {
  it("renders the fixed sidebar, global period controls and verified user", () => {
    render(<AppShell user={{ username: "demo-user" }}><p>Page content</p></AppShell>);
    expect(screen.getByRole("navigation", { name: "Business menu" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Overview/ })).toHaveAttribute("href", "/overview?period=2026-10&compare=2026-09");
    expect(screen.getByLabelText("Global reporting period")).toBeInTheDocument();
    expect(screen.getAllByText("demo-user")).toHaveLength(2);
    expect(screen.getByText("Connected app-93ad65ae")).toBeInTheDocument();
    expect(screen.getByText("Page content")).toBeInTheDocument();
  });
});
