import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Oturum gerekli" }, { status: 401 });
  const unread = await db.notification.count({ where: { userId: user.id, readAt: null } });
  if (req.nextUrl.searchParams.get("count")) return NextResponse.json({ unread });
  const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 });
  return NextResponse.json({ unread, items: items.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() })) });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Oturum gerekli" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const where = body.all ? { userId: user.id, readAt: null } : { userId: user.id, id: String(body.id ?? "") };
  await db.notification.updateMany({ where, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
