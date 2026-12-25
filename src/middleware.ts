import { NextResponse, type NextRequest } from "next/server";

/**
 * Ön filtre: oturum çerezi olmayan istekleri giriş sayfasına yönlendirir.
 * Asıl yetki kontrolü (rol, kayıt sahipliği) her sayfa, aksiyon ve API ucunda sunucuda yapılır.
 */
const PUBLIC = ["/giris", "/api/health", "/manifest.webmanifest", "/sw.js", "/icon.svg"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname.startsWith(p)) || pathname.startsWith("/_next")) return NextResponse.next();
  if (!req.cookies.get("ssys_session")) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Oturum gerekli" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/giris";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
