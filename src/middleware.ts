import { publicDemo } from "./lib/demo-roles";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Ön filtre: oturum çerezi olmayan istekleri giriş sayfasına yönlendirir.
 * Asıl yetki kontrolü (rol, kayıt sahipliği) her sayfa, aksiyon ve API ucunda sunucuda yapılır.
 */
const PUBLIC = ["/giris", "/api/health", "/manifest.webmanifest", "/sw.js", "/icon.svg"];

export function middleware(req: NextRequest) {
  if ((process.env.VERCEL || process.env.DEMO_MODE === "1") && !publicDemo) {
    const password = process.env.DEMO_ACCESS_PASSWORD;
    if (!password || password.length < 16) return new NextResponse("Demo kapalı", { status: 503 });
    if (req.headers.get("authorization") !== "Basic " + btoa("demo:" + password)) {
      return new NextResponse("Demo erişimi gerekli", { status: 401, headers: {
        "WWW-Authenticate": 'Basic realm="Staj Demo"', "Cache-Control": "no-store",
      } });
    }
  }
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
