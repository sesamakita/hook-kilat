import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "hookkilat-data")
  : path.resolve("data");
const DB_PATH = path.join(DATA_DIR, "db.json");

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = { users: [], transactions: [], trials: {} };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), "utf8");
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DB_PATH, "utf8");
  const parsed = JSON.parse(raw);
  if (!parsed.trials) parsed.trials = {};
  return parsed;
}

function writeDb(data) {
  ensureDb();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, DB_PATH);
}

function generateAccessToken() {
  const code = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `HK-${code}`;
}

export function normalizeContact(contact) {
  return String(contact || "").trim().toLowerCase();
}

export function findUserByToken(token) {
  if (!token) return null;
  const normalized = String(token).trim().toUpperCase();
  const db = readDb();
  return db.users.find((u) => u.token === normalized) || null;
}

export function findUserByContact(contact) {
  const norm = normalizeContact(contact);
  if (!norm) return null;
  const db = readDb();
  return db.users.find((u) => u.contact === norm) || null;
}

export function upsertUserByContact(contact, addCredits, tier = "receh") {
  const db = readDb();
  const norm = normalizeContact(contact);
  const now = new Date().toISOString();

  let user = db.users.find((u) => u.contact === norm);
  if (!user) {
    user = {
      id: crypto.randomUUID(),
      contact: norm,
      token: generateAccessToken(),
      credits: addCredits,
      tier,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
  } else {
    user.credits += addCredits;
    if (tier === "hemat") {
      user.tier = "hemat";
    }
    user.updatedAt = now;
  }

  writeDb(db);
  return user;
}

export function deductUserCredit(token) {
  const db = readDb();
  const normalized = String(token || "").trim().toUpperCase();
  const user = db.users.find((u) => u.token === normalized);
  if (!user || user.credits < 1) {
    return null;
  }
  user.credits -= 1;
  user.updatedAt = new Date().toISOString();
  writeDb(db);
  return user;
}

export function getPendingTotalAmounts() {
  const db = readDb();
  return new Set(
    db.transactions
      .filter((t) => t.status === "PENDING")
      .map((t) => Number(t.totalAmount || t.amount || 0))
  );
}

export function createTransaction({
  orderId,
  contact,
  packageId,
  baseAmount,
  uniqueCode,
  totalAmount,
  credits,
  tier,
  qrisPayload,
}) {
  const db = readDb();
  const now = new Date().toISOString();
  const finalAmount = Number(totalAmount || baseAmount || 0);
  const tx = {
    id: crypto.randomUUID(),
    orderId,
    contact: normalizeContact(contact),
    packageId,
    baseAmount: Number(baseAmount || finalAmount),
    uniqueCode: Number(uniqueCode || 0),
    totalAmount: finalAmount,
    amount: finalAmount,
    credits,
    tier,
    status: "PENDING",
    qrisPayload,
    tokenIssued: null,
    createdAt: now,
    paidAt: null,
  };
  db.transactions.push(tx);
  writeDb(db);
  return tx;
}

export function getTransactionByOrderId(orderId) {
  const db = readDb();
  return db.transactions.find((t) => t.orderId === orderId) || null;
}

export function findPendingTransactionByAmount(totalAmount) {
  const num = Number(totalAmount);
  if (!num) return null;
  const db = readDb();
  return [...db.transactions]
    .reverse()
    .find((t) => t.status === "PENDING" && Number(t.totalAmount || t.amount) === num) || null;
}

export function listRecentOrders(limit = 30) {
  const db = readDb();
  return [...db.transactions].slice(-limit).reverse();
}

export function markTransactionPaid(orderId) {
  const db = readDb();
  const tx = db.transactions.find((t) => t.orderId === orderId);
  if (!tx) return null;

  // Idempotent: if already PAID, return existing transaction and user
  if (tx.status === "PAID") {
    const existingUser = db.users.find((u) => u.contact === tx.contact) || null;
    return { transaction: tx, user: existingUser, alreadyPaid: true };
  }

  tx.status = "PAID";
  tx.paidAt = new Date().toISOString();
  writeDb(db);

  const user = upsertUserByContact(tx.contact, tx.credits, tx.tier);

  // Save issued token back onto transaction for easy lookup on status polling
  const dbAfter = readDb();
  const txAfter = dbAfter.transactions.find((t) => t.orderId === orderId);
  if (txAfter) {
    txAfter.tokenIssued = user.token;
    writeDb(dbAfter);
  }

  return { transaction: txAfter || tx, user, alreadyPaid: false };
}

export function canUseTrial(ip, maxPerDay = 2) {
  const db = readDb();
  const today = new Date().toISOString().slice(0, 10);
  const key = `${String(ip || "unknown")}:${today}`;
  const count = db.trials[key] || 0;
  return count < maxPerDay;
}

export function recordTrialUsage(ip) {
  const db = readDb();
  const today = new Date().toISOString().slice(0, 10);
  const key = `${String(ip || "unknown")}:${today}`;
  db.trials[key] = (db.trials[key] || 0) + 1;
  writeDb(db);
  return db.trials[key];
}
