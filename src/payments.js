import crypto from "node:crypto";

export const PACKAGES = {
  receh_5k: {
    id: "receh_5k",
    name: "Paket Receh",
    price: 5000,
    credits: 10,
    tier: "receh",
    description: "10 Kredit Generate Hook, Script & Caption",
  },
  hemat_10k: {
    id: "hemat_10k",
    name: "Paket Hemat Pro",
    price: 10000,
    credits: 25,
    tier: "hemat",
    description: "25 Kredit Generate + Mode Hard-Selling & Storytelling",
  },
};

export function createOrderId() {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `HKORD-${Date.now()}-${rand}`;
}

export function buildSandboxQrisPayload({ orderId, amount }) {
  // Format simulasi QRIS string untuk dirender sebagai QR code di frontend
  return `00020101021226580016ID.CO.HOOKKILAT.WWW01189360099900000000010215${orderId}520459995303360540${amount}5802ID5912HOOKKILAT ID6007JAKARTA6304ABCD`;
}
