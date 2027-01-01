import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db, parseJson } from "@/lib/db";
import { askQuestion } from "@/lib/chat/engine";
import { rateLimit } from "@/lib/rate-limit";

function serialize(m: { id: string; role: string; content: string; outcome: string | null; sources: string | null; reviewStatus: string; staffAnswer: string | null; createdAt: Date }) {
  return { id: m.id, role: m.role, content: m.content, outcome: m.outcome, sources: parseJson(m.sources, []), reviewStatus: m.reviewStatus, staffAnswer: m.staffAnswer, createdAt: m.createdAt.toISOString() };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Oturum gerekli" }, { status: 401 });
  const conv = await db.chatConversation.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { messages: { orderBy: { createdAt: "desc" }, take: 100 } },
  });
  return NextResponse.json({ conversationId: conv?.id ?? null, messages: conv?.messages.reverse().map(serialize) ?? [] });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Oturum gerekli" }, { status: 401 });
  if (!rateLimit(`chat:${user.id}`, 20, 60_000)) return NextResponse.json({ error: "Çok fazla soru gönderdiniz. Lütfen bir dakika sonra tekrar deneyiniz." }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const question = String(body.question ?? "").trim();
  if (question.length < 3) return NextResponse.json({ error: "Lütfen sorunuzu yazınız." }, { status: 400 });
  const res = await askQuestion(user.id, question, body.conversationId ? String(body.conversationId) : null);
  return NextResponse.json({ conversationId: res.conversationId, message: serialize(res.message) });
}
