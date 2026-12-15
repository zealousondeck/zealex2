const BITREFILL_BASE = (process.env.BITREFILL_BASE_URL || "https://bitrefill.com").replace(/\/+$/, "");

function authHeader() {
  const key = (process.env.BITREFILL_API_KEY ?? "").trim();
  const secret = (process.env.BITREFILL_API_SECRET ?? "").trim();
  if (!key) throw new Error("BITREFILL_API_KEY is not configured.");
  const token = Buffer.from(`${key}:${secret}`).toString("base64");
  return `Basic ${token}`;
}

export async function createBitrefillOrder(params: {
  productSlug: string;
  value: number;
  recipientEmail: string;
  reference: string;
}) {
  const res = await fetch(`${BITREFILL_BASE}/invoices`, {
    method: "POST",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      products: [{ product_id: params.productSlug, value: params.value, quantity: 1 }],
      payment_method: "balance",
      auto_pay: true,
      webhook_url: "https://zealexexchange.com",
      user_ref: params.reference,
      delivery_email: params.recipientEmail,
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((json as { message?: string } | null)?.message || `Bitrefill order error (${res.status})`);
  }
  return json;
}