import { beforeEach, expect, it, vi } from "vitest";
import { loginAction, logoutAction } from "@/app/giris/actions";

const deps = vi.hoisted(() => ({
  findUnique: vi.fn(), update: vi.fn(), createSession: vi.fn(), destroySession: vi.fn(),
  verifyPassword: vi.fn(), rateLimit: vi.fn(), redirect: vi.fn(), audit: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: deps.redirect, RedirectType: { replace: "replace" } }));
vi.mock("@/lib/auth", () => ({
  createSession: deps.createSession, destroySession: deps.destroySession, verifyPassword: deps.verifyPassword,
}));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: deps.findUnique, update: deps.update } } }));
vi.mock("@/lib/audit", () => ({ audit: deps.audit }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: deps.rateLimit }));

const user = { id: "demo", role: "STUDENT", isActive: true, passwordHash: "hash" };
function login() {
  const form = new FormData();
  form.set("email", " Demo@DEMO.EDU.TR ");
  form.set("password", "demo");
  return loginAction(null, form);
}

beforeEach(() => {
  vi.resetAllMocks();
  deps.rateLimit.mockReturnValue(true);
  deps.findUnique.mockResolvedValue(user);
  deps.verifyPassword.mockResolvedValue(true);
  deps.redirect.mockImplementation(() => { throw new Error("NEXT_REDIRECT"); });
});

it.each([
  ["STUDENT", "/ogrenci"], ["COMMISSION", "/komisyon"], ["ADVISOR", "/danisman"], ["ADMIN", "/yonetim"],
])("%s oturumu tamamlanınca doğrudan %s açılır", async (role, path) => {
  deps.findUnique.mockResolvedValue({ ...user, role });
  let ready = false;
  deps.createSession.mockImplementation(async () => {
    await Promise.resolve();
    ready = true;
  });
  deps.redirect.mockImplementation(() => {
    expect(ready).toBe(true);
    throw new Error("NEXT_REDIRECT");
  });
  await expect(login()).rejects.toThrow("NEXT_REDIRECT");
  expect(deps.findUnique).toHaveBeenCalledWith({ where: { email: "demo@demo.edu.tr" } });
  expect(deps.createSession).toHaveBeenCalledExactlyOnceWith(user.id);
  expect(deps.redirect).toHaveBeenCalledExactlyOnceWith(path, "replace");
});

it("hatalı parolada oturum açmaz, ikinci denemede yeniden girişe izin verir", async () => {
  deps.verifyPassword.mockResolvedValueOnce(false);
  expect(await login()).toEqual({ok:false, error:"E-posta veya parola hatalı."});
  expect(deps.createSession).not.toHaveBeenCalled();
  expect(deps.redirect).not.toHaveBeenCalled();
  await expect(login()).rejects.toThrow("NEXT_REDIRECT");
  expect(deps.createSession).toHaveBeenCalledTimes(1);
});

it("pasif hesap için oturum oluşturmaz", async () => {
  deps.findUnique.mockResolvedValue({ ...user, isActive:false });
  expect((await login()).ok).toBe(false);
  expect(deps.createSession).not.toHaveBeenCalled();
  expect(deps.redirect).not.toHaveBeenCalled();
});

it("deneme sınırında kullanıcı sorgulamaz", async () => {
  deps.rateLimit.mockReturnValue(false);
  expect((await login()).ok).toBe(false);
  expect(deps.findUnique).not.toHaveBeenCalled();
});

it("çıkışta oturumu silip girişe döner", async () => {
  await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT");
  expect(deps.destroySession).toHaveBeenCalledBefore(deps.redirect);
  expect(deps.redirect).toHaveBeenCalledExactlyOnceWith("/giris", "replace");
});
