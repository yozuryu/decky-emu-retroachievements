import { act, type ChangeEventHandler, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AccountSettings } from "../src/AccountSettings";
import { useAccountVersion } from "../src/account";

const backend = vi.hoisted(() => ({ calls: {} as Record<string, (...args: unknown[]) => Promise<unknown>> }));

vi.mock("@decky/api", () => ({
  callable:
    (method: string) =>
    (...args: unknown[]) =>
      backend.calls[method](...args),
}));

vi.mock("@decky/ui", () => {
  const Group = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    PanelSection: Group,
    PanelSectionRow: Group,
    Field: Group,
    ButtonItem: ({ children, disabled, onClick }: { children: ReactNode; disabled: boolean; onClick(): void }) => (
      <button type="button" disabled={disabled} onClick={onClick}>
        {children}
      </button>
    ),
    // Like Steam's: `type` reaches the input, `bIsPassword` does nothing.
    TextField: (props: { type?: string; value: string; onChange: ChangeEventHandler<HTMLInputElement> }) => (
      <input type={props.type ?? "text"} value={props.value} onChange={props.onChange} />
    ),
  };
});

const KEY = "secret-key";
const Version = () => <i>{useAccountVersion()}</i>;

let root: Root;
let page: HTMLElement;

const open = () =>
  act(async () =>
    root.render(
      <>
        <AccountSettings />
        <Version />
      </>,
    ),
  );
const button = () => page.querySelector("button") as HTMLButtonElement;
const version = () => Number(page.querySelector("i")?.textContent);
const press = () => act(async () => button().click());

async function type(field: "text" | "password", value: string) {
  const input = page.querySelector(`input[type=${field}]`) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function submit() {
  await type("text", "player");
  await type("password", KEY);
  await press();
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  backend.calls = {
    get_username: vi.fn(async () => null),
    sign_in: vi.fn(async () => ({ username: "Player" })),
    sign_out: vi.fn(async () => undefined),
    log_warning: vi.fn(async () => undefined),
  };
  page = document.body.appendChild(document.createElement("div"));
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  page.remove();
  vi.unstubAllGlobals();
});

test("signs in, then out, and tells open game pages each time", async () => {
  await open();
  expect(button().disabled).toBe(true);
  const before = version();

  await submit();
  expect(page.textContent).toContain("Player");
  expect(page.querySelector("input")).toBeNull();
  expect(version()).toBe(before + 1);

  await press();
  expect(backend.calls.sign_out).toHaveBeenCalledOnce();
  expect(page.querySelector<HTMLInputElement>("input[type=password]")?.value).toBe("");
  expect(version()).toBe(before + 2);
});

test("sends the key in a form that does not show when it is printed", async () => {
  await open();
  await submit();
  const args = vi.mocked(backend.calls.sign_in).mock.calls[0];
  expect(JSON.stringify(args)).toBe(JSON.stringify(["player", KEY]));
  expect(String(args)).toBe("player,[object Object]");
});

test("explains a refused key and lets the player correct it", async () => {
  backend.calls.sign_in = async () => ({ error: "key-rejected" });
  await open();
  await submit();
  expect(page.textContent).toContain("did not accept this key");
  expect(button().disabled).toBe(false);
});

test("recovers when the backend fails", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  backend.calls.sign_in = async () => {
    throw new Error("backend is gone");
  };
  await open();
  await submit();
  expect(page.textContent).toContain("Something went wrong");
  expect(button().disabled).toBe(false);
  expect(backend.calls.log_warning).toHaveBeenCalledOnce();
});
