import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const CONFIG_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), "hookkilat-data", "ai-config.json")
  : path.resolve("data", "ai-config.json");
const AI_TIMEOUT_MS = 35000;

const GOAL_LABELS = {
  edukasi: "Edukasi / Tips Singkat",
  jualan: "Jualan / Affiliate (Keranjang Kuning)",
  quote: "Quote / Motivasi / Refleksi",
  tema: "Penyampaian Tema / Opini / Cerita",
  "hard-selling": "Hard-Selling Konversi Tinggi",
  storytelling: "Storytelling Emosional / Relatable",
};

const TONE_LABELS = {
  gaul: "Santai, Gaul, & Dekat dengan Audiens",
  tegas: "Tegas, Cepat, & To-the-point",
  ramah: "Ramah, Hangat, & Meyakinkan",
};

const NICHE_LABELS = {
  affiliate: "Affiliate TikTok / Shopee Video",
  umkm: "UMKM Kuliner & Produk Harian",
  personal: "Personal Branding & Kreator Edukasi",
  umum: "Konten Umum, Quote, & Tema Bebas",
};

const PLATFORM_LABELS = {
  tiktok: "TikTok (cepat, hook kuat di 3 detik pertama, CTA keranjang kuning/komen)",
  shopee: "Shopee Video (review jujur, to-the-point, CTA cek keranjang oranye)",
  reels: "Instagram Reels (estetik, saveable/shareable, CTA save/bagikan/link bio)",
};

function readSavedConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return {};
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    return {};
  }
}

export function saveAiConfig(newConfig) {
  const dir = path.dirname(CONFIG_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const current = readSavedConfig();
  const merged = {
    provider: newConfig.provider || current.provider || "auto",
    geminiKey: newConfig.geminiKey !== undefined ? String(newConfig.geminiKey).trim() : (current.geminiKey || ""),
    geminiModel: newConfig.geminiModel !== undefined ? String(newConfig.geminiModel).trim() : (current.geminiModel || ""),
    baseUrl: newConfig.baseUrl !== undefined ? String(newConfig.baseUrl).trim() : (current.baseUrl || ""),
    apiKey: newConfig.apiKey !== undefined ? String(newConfig.apiKey).trim() : (current.apiKey || ""),
    model: newConfig.model !== undefined ? String(newConfig.model).trim() : (current.model || ""),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), "utf8");
  return getPublicAiConfig();
}

export function getEffectiveAiConfig(override = {}) {
  const saved = readSavedConfig();
  const geminiKey = (override.geminiKey !== undefined && override.geminiKey !== "")
    ? String(override.geminiKey).trim()
    : (saved.geminiKey || process.env.GEMINI_API_KEY || "");
  const geminiModel = (override.geminiModel !== undefined && override.geminiModel !== "")
    ? String(override.geminiModel).trim()
    : (saved.geminiModel || process.env.GEMINI_MODEL || "gemini-2.5-flash");
  const baseUrl = (override.baseUrl !== undefined && override.baseUrl !== "")
    ? String(override.baseUrl).trim()
    : (saved.baseUrl || process.env.AI_BASE_URL || "");
  const apiKey = (override.apiKey !== undefined && override.apiKey !== "")
    ? String(override.apiKey).trim()
    : (saved.apiKey || process.env.AI_API_KEY || "");
  const model = (override.model !== undefined && override.model !== "")
    ? String(override.model).trim()
    : (saved.model || process.env.AI_MODEL || "gpt-4o-mini");

  let provider = override.provider || saved.provider || "auto";
  if (provider === "auto") {
    if (baseUrl && apiKey) provider = "openai-compatible";
    else if (geminiKey) provider = "gemini";
    else provider = "local";
  }

  return { provider, geminiKey, geminiModel, baseUrl, apiKey, model };
}

function maskSecret(val) {
  if (!val) return "";
  if (val.length <= 8) return "****";
  return `${val.slice(0, 4)}...${val.slice(-4)}`;
}

export function getPublicAiConfig() {
  const cfg = getEffectiveAiConfig();
  return {
    provider: cfg.provider,
    geminiModel: cfg.geminiModel,
    hasGeminiKey: Boolean(cfg.geminiKey),
    geminiKeyMasked: maskSecret(cfg.geminiKey),
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    hasApiKey: Boolean(cfg.apiKey),
    apiKeyMasked: maskSecret(cfg.apiKey),
  };
}

function buildPrompt({ goal, niche, platform, topic, audienceOrPromo, tone }) {
  const goalText = GOAL_LABELS[goal] || goal;
  const nicheText = NICHE_LABELS[niche] || niche;
  const platformText = PLATFORM_LABELS[platform] || PLATFORM_LABELS.tiktok;
  const toneText = TONE_LABELS[tone] || tone;
  const isNonSelling = goal === "quote" || goal === "tema" || goal === "edukasi";
  const extraLine = audienceOrPromo
    ? `\n- Target Audiens / Promo Tambahan: ${audienceOrPromo}`
    : "";

  return `Kamu adalah copywriter dan scriptwriter video pendek (TikTok, Instagram Reels, Shopee Video) spesialis pasar Indonesia.

Buat paket konten siap rekam dan siap posting berdasarkan detail berikut:
- Platform Target: ${platformText}
- Tujuan Konten: ${goalText}
- Niche: ${nicheText}
- Topik / Tema / Produk: ${topic}${extraLine}
- Gaya Bahasa: ${toneText}

Aturan Wajib:
1. Gunakan Bahasa Indonesia lisan yang natural, mengalir seperti kreator Indonesia asli (JANGAN kaku seperti terjemahan atau artikel).
2. DILARANG KERAS memakai kata klise AI seperti: "di era digital ini", "jangan lewatkan", "penasaran? simak sampai habis", "solusi terbaik untuk Anda", "tunggu apa lagi", "yuk buruan".
3. Buat tepat 3 opsi hook dengan sudut pandang berbeda (misal: Stop Scroll/Penasaran, Relatable, Refleksi/Bukti). Setiap "spokenHook" maksimal 18 kata agar pas diucapkan/ditulis di 3 detik pertama, lengkap dengan "visualCue" (arahan adegan kamera/B-roll).
4. Script video berdurasi 15-30 detik dengan struktur: estimatedDuration, hook, problemOrProof, solutionOrProduct, cta (${isNonSelling ? "Fokus pada pesan/quote/tema tanpa memaksakan jualan; CTA arahkan ke save, share, tag teman, atau komentar" : "CTA arahkan ke keranjang kuning/link bio untuk jualan"}).
5. Sertakan caption pendek yang memancing interaksi dan tepat 5 hashtag relevan pasar Indonesia.

Kembalikan HANYA JSON valid (tanpa teks tambahan) dengan struktur persis:
{
  "hooks": [
    { "angle": "string", "visualCue": "string", "spokenHook": "string" }
  ],
  "script": {
    "estimatedDuration": "string",
    "hook": "string",
    "problemOrProof": "string",
    "solutionOrProduct": "string",
    "cta": "string"
  },
  "caption": "string",
  "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4", "#tag5"]
}`;
}

function extractJson(rawText) {
  const trimmed = String(rawText || "").trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Output AI tidak berformat JSON yang valid.");
  }
}

function normalizeAiResult(data, source) {
  const hooks = Array.isArray(data?.hooks) && data.hooks.length > 0
    ? data.hooks.slice(0, 3).map((h, i) => ({
        angle: String(h?.angle || `Opsi Hook ${i + 1}`),
        visualCue: String(h?.visualCue || "Tampilkan produk/subjek utama secara close-up."),
        spokenHook: String(h?.spokenHook || ""),
      }))
    : null;

  if (!hooks || !hooks[0].spokenHook) {
    throw new Error("Output AI tidak memuat daftar hook yang lengkap.");
  }

  const s = data?.script || {};
  const script = {
    estimatedDuration: String(s.estimatedDuration || "20-25 detik"),
    hook: String(s.hook || hooks[0].spokenHook),
    problemOrProof: String(s.problemOrProof || ""),
    solutionOrProduct: String(s.solutionOrProduct || ""),
    cta: String(s.cta || "Cek keranjang kuning atau link di bio sekarang!"),
  };

  const hashtags = Array.isArray(data?.hashtags)
    ? data.hashtags.slice(0, 5).map((t) => {
        const clean = String(t || "").trim();
        return clean.startsWith("#") ? clean : `#${clean}`;
      }).filter(Boolean)
    : ["#fypindonesia", "#kontenkreator", "#tipskonten"];

  return {
    source,
    hooks,
    script,
    caption: String(data?.caption || ""),
    hashtags,
  };
}

function parseProviderError(status, errText, label) {
  try {
    const parsed = JSON.parse(errText);
    const msg = parsed?.error?.message || parsed?.message || errText;
    return `${label} (${status}): ${String(msg).slice(0, 220)}`;
  } catch {
    return `${label} (${status}): ${String(errText || "Unknown error").slice(0, 220)}`;
  }
}

function buildLocalFallback({ goal, niche, platform, topic, audienceOrPromo, tone }) {
  const cleanTopic = topic.trim();
  const extraNote = audienceOrPromo ? ` (${audienceOrPromo.trim()})` : "";
  const isJualan = goal === "jualan" || goal === "hard-selling";
  const isQuote = goal === "quote";
  const isTema = goal === "tema";
  const isTegas = tone === "tegas";
  const basketLabel = platform === "shopee" ? "keranjang oranye" : "keranjang kuning";

  const hooks = isQuote
    ? [
        {
          angle: "Refleksi Singkat",
          visualCue: "B-roll suasana tenang (kopi pagi / jalan sore / langit senja) dengan teks besar di tengah layar.",
          spokenHook: `Pelan-pelan nggak apa-apa. Soal ${cleanTopic}, yang penting kamu nggak berhenti.`,
        },
        {
          angle: "Pengingat Diri (Relatable)",
          visualCue: "Video POV menatap jendela atau menulis di buku catatan, musik instrumental pelan.",
          spokenHook: `Kadang kita lupa soal ${cleanTopic}, padahal justru itu yang bikin hati lebih tenang.`,
        },
        {
          angle: "Kalimat Penampar Halus",
          visualCue: "Close-up wajah tenang lalu muncul teks quote baris demi baris.",
          spokenHook: isTegas
            ? `Ingat ini baik-baik soal ${cleanTopic}: jangan korbankan damai pikiranmu.`
            : `Buat kamu yang lagi mikirin ${cleanTopic}, semoga kalimat ini nemenin hari kamu.`,
        },
      ]
    : [
        {
          angle: "Pola Penasaran / Stop Scroll",
          visualCue: isTema
            ? `Bicara langsung ke kamera dengan ekspresi serius namun hangat membahas ${cleanTopic}.`
            : `Close-up ${cleanTopic} sambil digoyang pelan di depan kamera, pencahayaan terang.`,
          spokenHook: isTegas
            ? `Stop scroll! Kalau masih sering salah paham soal ${cleanTopic}, tonton 20 detik ini.`
            : `Jujur baru ngeh, ternyata ${cleanTopic} tuh ngaruh banget kalau kita lihat dari sisi ini...`,
        },
        {
          angle: "Masalah Sehari-hari (Relatable)",
          visualCue: "Ekspresi kaget/capek melihat situasi umum, lalu langsung cut ke inti pembahasan.",
          spokenHook: isJualan
            ? `Capek nggak sih keluar duit buat ${cleanTopic} tapi hasilnya gitu-gitu aja?`
            : `Banyak yang ngira ${cleanTopic} itu sepele, padahal dampaknya kerasa setiap hari.`,
        },
        {
          angle: isTema ? "Sudut Pandang Baru" : "Bukti & Hasil Cepat",
          visualCue: isTema
            ? "Tampilkan teks poin utama di layar sambil B-roll aktivitas harian."
            : "Tampilkan hasil before-after atau demo langsung dalam 2 detik pertama.",
          spokenHook: isTema
            ? `Ini alasan kenapa topik ${cleanTopic} layak banget kita bahas hari ini.`
            : `Ini alasan kenapa ${cleanTopic} lagi banyak dicari minggu ini—lihat bedanya.`,
        },
      ];

  const script = {
    estimatedDuration: "20-25 detik",
    hook: hooks[0].spokenHook,
    problemOrProof: isJualan
      ? `Biasanya orang ragu coba ${cleanTopic} karena takut zonk atau ribet. Padahal setelah dipakai rutin, kerasa banget bedanya dari hari pertama.`
      : isQuote
        ? `Sering kali kita terlalu keras sama diri sendiri saat melewati fase ${cleanTopic}, sampai lupa menghargai langkah kecil yang sudah ditempuh.`
        : `Kebanyakan orang langsung skip detail kecil di ${cleanTopic}, padahal justru bagian itu yang paling menentukan hasilnya.`,
    solutionOrProduct: isJualan
      ? `Kelebihan ${cleanTopic}${extraNote} ini ada di kualitasnya yang konsisten, praktis dipakai harian, dan harganya masih ramah di kantong.`
      : isQuote
        ? `Nggak harus langsung sempurna hari ini. Cukup ambil satu napas, fokus ke hal yang bisa kamu kendalikan soal ${cleanTopic}.`
        : `Cukup ubah cara pandang kita terhadap ${cleanTopic}${extraNote} mulai dari hal paling sederhana yang bisa dilakukan hari ini.`,
    cta:
      niche === "affiliate" || isJualan
        ? `Mumpung stok & promonya masih aman, langsung cek ${basketLabel} atau klik link di bio sekarang.`
        : isQuote
          ? "Save video ini buat pengingat nanti, atau kirim ke teman yang lagi butuh dengar ini."
          : platform === "reels"
            ? "Save Reels ini biar nggak lupa, dan bagikan ke teman yang perlu tahu!"
            : "Save video ini biar nggak lupa, dan tulis pendapatmu di kolom komentar!",
  };

  const caption = isJualan
    ? `Nggak perlu bingung lagi soal ${cleanTopic}. Praktis, kepake banget buat harian, dan worth it dicoba sekarang. Cek detailnya di keranjang kuning ya!`
    : isQuote
      ? `Sedikit pengingat hari ini soal ${cleanTopic}. Simpan kalau relate ya.`
      : `Obrolan singkat seputar ${cleanTopic} yang sering kelewat. Menurutmu gimana?`;

  const hashtags = [
    "#kontenkreator",
    isQuote ? "#quotesindonesia" : "#tipskonten",
    niche === "affiliate" ? "#racuntiktok" : niche === "umum" ? "#refleksiharian" : "#umkmindonesia",
    isJualan ? "#rekomendasiproduk" : "#ceritahariini",
    "#fypindonesia",
  ];

  return {
    source: "local-template",
    hooks,
    script,
    caption,
    hashtags,
  };
}

async function callGemini(cfg, prompt) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cfg.geminiModel || "gemini-2.5-flash"
  )}:generateContent?key=${encodeURIComponent(cfg.geminiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.85,
        maxOutputTokens: 1000,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(parseProviderError(response.status, errText, "Gemini API"));
  }

  const payload = await response.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error("Respons Gemini kosong.");
  return normalizeAiResult(extractJson(rawText), "gemini-api");
}

async function callOpenAiCompatible(cfg, prompt) {
  const cleanBase = cfg.baseUrl.replace(/\/+$/, "");
  const endpoint = cleanBase.endsWith("/chat/completions")
    ? cleanBase
    : `${cleanBase}/chat/completions`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    body: JSON.stringify({
      model: cfg.model || "gpt-4o-mini",
      temperature: 0.85,
      max_tokens: 1000,
      messages: [
        { role: "system", content: "Kamu adalah AI copywriter Indonesia. Selalu balas dengan JSON valid saja." },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(parseProviderError(response.status, errText, "Custom AI API"));
  }

  const payload = await response.json();
  const rawText = payload?.choices?.[0]?.message?.content;
  if (!rawText) throw new Error("Respons AI kosong.");
  return normalizeAiResult(extractJson(rawText), "custom-ai");
}

export async function testAiConnection(override = {}) {
  const cfg = getEffectiveAiConfig(override);
  const start = Date.now();

  if (cfg.provider === "local") {
    return {
      ok: true,
      provider: "local",
      model: "local-template",
      latencyMs: Date.now() - start,
      message: "Mode Template Lokal aktif (tanpa API eksternal).",
    };
  }

  if (cfg.provider === "gemini") {
    if (!cfg.geminiKey) {
      throw new Error("Gemini API Key belum diisi.");
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cfg.geminiModel || "gemini-2.5-flash"
    )}:generateContent?key=${encodeURIComponent(cfg.geminiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Balas hanya dengan kata: OK" }] }],
        generationConfig: { maxOutputTokens: 16 },
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(parseProviderError(res.status, errText, "Gemini API"));
    }
    return {
      ok: true,
      provider: "gemini",
      model: cfg.geminiModel || "gemini-2.5-flash",
      latencyMs: Date.now() - start,
      message: "Koneksi Google Gemini berhasil!",
    };
  }

  if (cfg.provider === "openai-compatible") {
    if (!cfg.baseUrl || !cfg.apiKey) {
      throw new Error("Base URL dan API Key wajib diisi untuk mode AI Lain.");
    }
    const cleanBase = cfg.baseUrl.replace(/\/+$/, "");
    const endpoint = cleanBase.endsWith("/chat/completions")
      ? cleanBase
      : `${cleanBase}/chat/completions`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        model: cfg.model || "gpt-4o-mini",
        max_tokens: 16,
        messages: [{ role: "user", content: "Balas hanya dengan kata: OK" }],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(parseProviderError(res.status, errText, "Custom AI API"));
    }
    return {
      ok: true,
      provider: "openai-compatible",
      model: cfg.model || "gpt-4o-mini",
      latencyMs: Date.now() - start,
      message: "Koneksi Custom AI berhasil!",
    };
  }

  throw new Error("Provider AI tidak dikenali.");
}

export async function generateContentPackage(input) {
  const cfg = getEffectiveAiConfig();
  const prompt = buildPrompt(input);

  if (cfg.provider === "openai-compatible") {
    if (!cfg.baseUrl || !cfg.apiKey) {
      throw new Error("Konfigurasi Custom AI belum lengkap (Base URL / API Key kosong).");
    }
    return callOpenAiCompatible(cfg, prompt);
  }
  if (cfg.provider === "gemini") {
    if (!cfg.geminiKey) {
      throw new Error("Gemini API Key belum diisi.");
    }
    return callGemini(cfg, prompt);
  }
  return buildLocalFallback(input);
}
