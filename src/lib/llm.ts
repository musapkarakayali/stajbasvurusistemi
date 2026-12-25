/**
 * Dil modeli adaptörü (opsiyonel).
 *
 * Varsayılan: "none" → sistem yalnızca yerel, deterministik kural/özet motorlarını kullanır.
 * "openai-compatible" → kurum içinde çalışan Ollama / vLLM / LM Studio veya Türkiye lokasyonlu
 * bir GPU servisi gibi OpenAI uyumlu bir uç noktaya bağlanır.
 *
 * KVKK koruması: Uç nokta yerel/özel ağ adresi değilse LLM_ALLOW_EXTERNAL=true olmadıkça
 * çağrı yapılmaz. Gerçek kişisel veri varken bu değer false kalmalıdır.
 */
export type LlmStatus = { enabled: boolean; provider: string; model?: string; reason?: string; local?: boolean };

function isPrivateHost(url: string) {
  try {
    const h = new URL(url).hostname;
    return h === "localhost" || h === "127.0.0.1" || h.endsWith(".local") || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  } catch {
    return false;
  }
}

export function llmStatus(): LlmStatus {
  const provider = process.env.LLM_PROVIDER || "none";
  if (provider === "none") return { enabled: false, provider, reason: "LLM devre dışı; yerel kural tabanlı motor kullanılıyor." };
  const base = process.env.LLM_BASE_URL || "";
  const local = isPrivateHost(base);
  if (!local && process.env.LLM_ALLOW_EXTERNAL !== "true") {
    return { enabled: false, provider, local, reason: "Uç nokta kurum ağı dışında ve LLM_ALLOW_EXTERNAL=false (KVKK koruması)." };
  }
  return { enabled: true, provider, model: process.env.LLM_MODEL, local };
}

export async function llmComplete(system: string, user: string, maxTokens = 400): Promise<string | null> {
  const st = llmStatus();
  if (!st.enabled) return null;
  try {
    const res = await fetch(`${process.env.LLM_BASE_URL!.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(process.env.LLM_API_KEY ? { authorization: `Bearer ${process.env.LLM_API_KEY}` } : {}) },
      body: JSON.stringify({
        model: process.env.LLM_MODEL,
        temperature: 0.1,
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return json.choices?.[0]?.message?.content?.trim() || null;
  } catch (e) {
    console.warn("[llm] çağrı başarısız, yerel motora dönülüyor:", (e as Error).message);
    return null;
  }
}
