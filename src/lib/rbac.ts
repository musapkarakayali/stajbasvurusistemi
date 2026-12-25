import type { Role } from "./constants";

/**
 * Rol → yetki eşlemesi. Yetkiler hem arayüzde (menü/buton görünürlüğü) hem de
 * sunucu tarafında (requirePermission) aynı tablodan kontrol edilir.
 */
export const PERMISSIONS = {
  "application.own": ["STUDENT"],
  "diary.own": ["STUDENT"],
  "application.review": ["COMMISSION"],
  "application.viewAll": ["COMMISSION", "ADMIN"],
  "insurance.export": ["COMMISSION"],
  "diary.review": ["COMMISSION"],
  "sicil.manage": ["COMMISSION"],
  "sicil.view": ["COMMISSION", "ADMIN"],
  "advisor.transfer": ["COMMISSION"],
  "advisor.view": ["ADVISOR"],
  "chat.review": ["COMMISSION"],
  "content.manage": ["COMMISSION", "ADMIN"],
  "rules.manage": ["COMMISSION", "ADMIN"],
  "calendar.manage": ["COMMISSION", "ADMIN"],
  "reports.view": ["COMMISSION", "ADMIN"],
  "users.manage": ["ADMIN"],
  "settings.manage": ["ADMIN"],
  "logs.view": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | string | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly string[]).includes(role);
}

export function homePathFor(role: Role | string): string {
  switch (role) {
    case "STUDENT":
      return "/ogrenci";
    case "COMMISSION":
      return "/komisyon";
    case "ADVISOR":
      return "/danisman";
    case "ADMIN":
      return "/yonetim";
    default:
      return "/giris";
  }
}
