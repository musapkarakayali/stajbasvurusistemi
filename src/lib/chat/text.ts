import { normalizeTr } from "../validators";

const STOP = new Set(
  ("acaba ama ancak bana beni benim bir biri birkac bu bunu buna da daha de diye en gibi hangi hem hep icin ile ise kac kadar ki mi mu mı mü nasil ne neden nerede nereden neler o olan olarak olur olursa sen siz sizin su sey ve veya ya yani yine zaten var yok midir mudur miyim muyum misin lazim gerekir gerekiyor gereken istiyorum ogrenmek merhaba hocam lutfen tesekkurler " +
    "kim kimin kime kendim kendi kendimiz ben biz yapmaliyim yapmam yapmamiz yapabilir yapabilirim yapiyor yapar ederim edebilir edilir mi musun simdi sonra once tam acil").split(" "),
);

/**
 * Türkçe için hafif kök bulma: normalize + 5 ve 4 harflik önekler
 * (eklemeli dilde "fişi / fişini / fişlerin" gibi çekimleri aynı köke bağlar).
 */
export function terms(text: string): string[] {
  const out: string[] = [];
  for (const w of normalizeTr(text).split(/[^a-z0-9]+/)) {
    if (w.length < 2 || STOP.has(w)) continue;
    if (/^\d+$/.test(w) || w.length <= 4) out.push(w);
    else out.push(w.slice(0, 5), w.slice(0, 4));
  }
  return out;
}

export function termString(text: string) {
  return Array.from(new Set(terms(text))).join(" ");
}

export type Doc = { id: string; terms: string[] };

/** BM25 sıralaması. Bilgi havuzu büyüdüğünde PostgreSQL FTS / pgvector ile değiştirilebilir. */
export function bm25(query: string[], docs: Doc[], k1 = 1.4, b = 0.75) {
  const N = docs.length || 1;
  const avgdl = docs.reduce((a, d) => a + d.terms.length, 0) / N || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d.terms)) df.set(t, (df.get(t) ?? 0) + 1);
  const q = Array.from(new Set(query));
  const idfOf = (t: string) => {
    const n = df.get(t) ?? 0;
    return Math.log(1 + (N - n + 0.5) / (n + 0.5));
  };
  // Havuzda hiç geçmeyen terimler en yüksek ağırlığı alır: sorunun ana konusu kaynakta
  // yoksa kapsama düşer ve sistem uydurmak yerine soruyu komisyona iletir.
  const totalIdf = q.reduce((a, t) => a + idfOf(t), 0) || 1;
  return docs
    .map((d) => {
      const tf = new Map<string, number>();
      for (const t of d.terms) tf.set(t, (tf.get(t) ?? 0) + 1);
      let score = 0;
      let matchedIdf = 0;
      for (const t of q) {
        const f = tf.get(t);
        if (!f) continue;
        const idf = idfOf(t);
        matchedIdf += idf;
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.terms.length) / avgdl)));
      }
      return { id: d.id, score, coverage: matchedIdf / totalIdf };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}

const DOMAIN = [
  "staj", "defte", "sicil", "sigor", "firma", "isyer", "isletm", "basvu", "form", "ek2", "ucret", "komis",
  "takvi", "tatil", "sinav", "gunu", "danis", "kase", "imza", "edevl", "devle", "belge", "evrak", "excel",
  "yoner", "yonet", "donem", "akade", "basla", "bitis", "bitir", "cumar", "obs", "zorun", "muhur", "zarf", "sgk", "iban", "bayra", "bildi", "not",
];

export function isDomainQuestion(text: string): boolean {
  const t = terms(text);
  return t.some((w) => DOMAIN.some((d) => w.startsWith(d.slice(0, Math.min(d.length, 5)))));
}
