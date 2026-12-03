import express from "express";
import path from "node:path";
import {
  findUserByToken,
  findUserByContact,
  deductUserCredit,
  createTransaction,
  getTransactionByOrderId,
  getPendingTotalAmounts,
  findPendingTransactionByAmount,
  listRecentOrders,
  markTransactionPaid,
  canUseTrial,
  recordTrialUsage,
} from "./src/db.js";
import {
  generateContentPackage,
  getPublicAiConfig,
  saveAiConfig,
  testAiConnection,
} from "./src/generator.js";
import { PACKAGES, createOrderId, generateUniqueCode, buildSandboxQrisPayload } from "./src/payments.js";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PAYMENT_MODE = process.env.PAYMENT_MODE || "sandbox";
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "hookkilat-sandbox-secret";
const ADMIN_PIN = process.env.ADMIN_PIN || "";
const ADMIN_WA = process.env.ADMIN_WA || "";
const MAX_TRIALS_PER_IP = Number(process.env.MAX_TRIALS_PER_IP || 2);

app.set("trust proxy", true);
app.use(express.json());
app.use(express.static(path.resolve("public")));

function requireAdminPin(req, res, next) {
  if (!ADMIN_PIN) return next();
  const provided = req.headers["x-admin-pin"] || "";
  if (provided !== ADMIN_PIN) {
    return res.status(401).json({ error: "PIN Admin salah atau belum diisi." });
  }
  return next();
}

app.get("/api/health", (_req, res) => {
  const ai = getPublicAiConfig();
  res.json({
    ok: true,
    service: "HookKilat",
    paymentMode: PAYMENT_MODE,
    aiProvider: ai.provider,
    adminPinRequired: Boolean(ADMIN_PIN),
    adminWa: ADMIN_WA,
  });
});

app.get("/api/config/ai", requireAdminPin, (_req, res) => {
  res.json(getPublicAiConfig());
});

app.post("/api/config/ai", requireAdminPin, (req, res) => {
  const { provider, geminiKey, geminiModel, baseUrl, apiKey, model } = req.body || {};
  const allowed = new Set(["auto", "gemini", "openai-compatible", "local"]);
  if (provider && !allowed.has(provider)) {
    return res.status(400).json({ error: "Provider AI tidak valid." });
  }
  const updated = saveAiConfig({
    provider,
    geminiKey,
    geminiModel,
    baseUrl,
    apiKey,
    model,
  });
  return res.json({ ok: true, config: updated });
});

app.post("/api/config/ai/test", requireAdminPin, async (req, res) => {
  try {
    const result = await testAiConnection(req.body || {});
    return res.json(result);
  } catch (err) {
    return res.status(400).json({ ok: false, error: err?.message || "Koneksi AI gagal." });
  }
});

app.get("/api/packages", (_req, res) => {
  res.json({ packages: Object.values(PACKAGES), paymentMode: PAYMENT_MODE });
});

app.get("/api/credits/check", (req, res) => {
  const token = req.query.token;
  const user = findUserByToken(token);
  if (!user) {
    return res.status(404).json({ error: "Kode akses tidak ditemukan." });
  }
  return res.json({
    token: user.token,
    contact: user.contact,
    credits: user.credits,
    tier: user.tier,
  });
});

app.get("/api/credits/recover", (req, res) => {
  const contact = String(req.query.contact || "").trim();
  if (contact.length < 4) {
    return res.status(400).json({ error: "Masukkan Email atau Nomor WhatsApp yang valid." });
  }
  const user = findUserByContact(contact);
  if (!user) {
    return res.status(404).json({ error: "Belum ada Kode Akses untuk Email/WhatsApp tersebut." });
  }
  return res.json({
    token: user.token,
    credits: user.credits,
    tier: user.tier,
  });
});

app.get("/api/admin/orders", requireAdminPin, (_req, res) => {
  return res.json({ ok: true, orders: listRecentOrders(30) });
});

app.post("/api/generate", async (req, res) => {
  try {
    const { goal, niche, platform, topic, audienceOrPromo, tone, token, isTrial } = req.body || {};

    const cleanTopic = String(topic || "").trim();
    if (cleanTopic.length < 3) {
      return res.status(400).json({ error: "Isi topik atau nama produk minimal 3 karakter." });
    }
    if (cleanTopic.length > 300) {
      return res.status(400).json({ error: "Topik maksimal 300 karakter agar hasil tetap fokus." });
    }
    const cleanExtra = String(audienceOrPromo || "").trim().slice(0, 100);

    const proGoals = new Set(["hard-selling", "storytelling"]);
    let user = null;

    if (token) {
      user = findUserByToken(token);
      if (!user) {
        return res.status(401).json({ error: "Kode akses tidak valid." });
      }
      if (user.credits < 1) {
        return res.status(402).json({ error: "Kredit habis. Silakan top up via QRIS." });
      }
      if (proGoals.has(goal) && user.tier !== "hemat") {
        return res.status(403).json({
          error: "Mode Hard-Selling & Storytelling khusus Paket Hemat Rp10.000.",
        });
      }
    } else if (isTrial) {
      if (proGoals.has(goal)) {
        return res.status(403).json({
          error: "Trial gratis hanya mendukung mode Edukasi atau Jualan dasar.",
        });
      }
      if (!canUseTrial(req.ip, MAX_TRIALS_PER_IP)) {
        return res.status(402).json({
          error: "Batas trial gratis harian sudah habis. Top up mulai Rp5.000 untuk lanjut!",
        });
      }
    } else {
      return res.status(402).json({
        error: "Trial gratis sudah digunakan. Masukkan Kode Akses atau top up mulai Rp5.000.",
      });
    }

    const result = await generateContentPackage({
      goal: goal || "jualan",
      niche: niche || "affiliate",
      platform: platform || "tiktok",
      topic: cleanTopic,
      audienceOrPromo: cleanExtra,
      tone: tone || "gaul",
    });

    let remainingCredits = null;
    if (user) {
      const updated = deductUserCredit(user.token);
      remainingCredits = updated ? updated.credits : 0;
    } else if (isTrial) {
      recordTrialUsage(req.ip);
    }

    return res.json({
      ok: true,
      remainingCredits,
      data: result,
    });
  } catch (err) {
    console.error("Generate error:", err);
    return res.status(502).json({
      error: err?.message || "Gagal menghasilkan konten dari AI. Coba lagi.",
    });
  }
});

app.post("/api/payments/create", (req, res) => {
  const { contact, packageId } = req.body || {};
  const pkg = PACKAGES[packageId];

  if (!pkg) {
    return res.status(400).json({ error: "Paket tidak valid." });
  }
  if (!contact || String(contact).trim().length < 4) {
    return res.status(400).json({ error: "Masukkan Email atau Nomor WhatsApp yang valid." });
  }

  const orderId = createOrderId();
  const pendingAmounts = getPendingTotalAmounts();
  const uniqueCode = generateUniqueCode(pkg.price, pendingAmounts);
  const totalAmount = pkg.price + uniqueCode;
  const qrisPayload = buildSandboxQrisPayload({ orderId, amount: totalAmount });

  const tx = createTransaction({
    orderId,
    contact,
    packageId: pkg.id,
    baseAmount: pkg.price,
    uniqueCode,
    totalAmount,
    credits: pkg.credits,
    tier: pkg.tier,
    qrisPayload,
  });

  return res.json({
    ok: true,
    paymentMode: PAYMENT_MODE,
    transaction: {
      orderId: tx.orderId,
      baseAmount: tx.baseAmount,
      uniqueCode: tx.uniqueCode,
      totalAmount: tx.totalAmount,
      amount: tx.totalAmount,
      credits: tx.credits,
      status: tx.status,
      qrisImageUrl: "/qris_dnapps.jpeg",
      qrisPayload: tx.qrisPayload,
    },
  });
});

app.get("/api/payments/status/:orderId", (req, res) => {
  const tx = getTransactionByOrderId(req.params.orderId);
  if (!tx) {
    return res.status(404).json({ error: "Transaksi tidak ditemukan." });
  }
  return res.json({
    orderId: tx.orderId,
    status: tx.status,
    amount: tx.totalAmount || tx.amount,
    uniqueCode: tx.uniqueCode || 0,
    credits: tx.credits,
    tokenIssued: tx.tokenIssued,
    paidAt: tx.paidAt,
  });
});

// Webhook endpoint siap pakai untuk payment gateway atau Android QRIS Listener (cocokkan orderId atau nominal unik)
app.post("/api/payments/webhook", (req, res) => {
  const secretHeader = req.headers["x-webhook-secret"];
  if (PAYMENT_MODE === "production" && secretHeader !== WEBHOOK_SECRET) {
    return res.status(401).json({ error: "Invalid webhook signature." });
  }

  const { orderId, totalAmount, amount, status } = req.body || {};
  const matchedOrderId =
    orderId || findPendingTransactionByAmount(totalAmount || amount)?.orderId;

  if (!matchedOrderId) {
    return res.status(400).json({ error: "orderId atau nominal unik PENDING tidak ditemukan." });
  }

  if (String(status).toUpperCase() !== "PAID") {
    return res.json({ ok: true, ignored: true });
  }

  const result = markTransactionPaid(matchedOrderId);
  if (!result) {
    return res.status(404).json({ error: "Transaksi tidak ditemukan." });
  }

  return res.json({
    ok: true,
    alreadyPaid: result.alreadyPaid,
    orderId: matchedOrderId,
    token: result.user?.token,
    credits: result.user?.credits,
  });
});

// Endpoint khusus Sandbox untuk demo 1-klik saat presentasi hari ke-7
app.post("/api/payments/simulate-paid", (req, res) => {
  if (PAYMENT_MODE !== "sandbox") {
    return res.status(403).json({ error: "Simulasi hanya aktif di mode sandbox." });
  }
  const { orderId } = req.body || {};
  if (!orderId) {
    return res.status(400).json({ error: "orderId wajib diisi." });
  }

  const result = markTransactionPaid(orderId);
  if (!result) {
    return res.status(404).json({ error: "Transaksi tidak ditemukan." });
  }

  return res.json({
    ok: true,
    status: "PAID",
    token: result.user.token,
    credits: result.user.credits,
    tier: result.user.tier,
  });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`HookKilat berjalan di http://localhost:${PORT} (mode: ${PAYMENT_MODE})`);
  });
}

export default app;
