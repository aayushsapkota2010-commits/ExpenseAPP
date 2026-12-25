import Stripe from "npm:stripe@17.7.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function resolveProPrice(stripe: Stripe, requested: string) {
  let productId: string | undefined;

  if (requested.startsWith("price_")) {
    const price = await stripe.prices.retrieve(requested);
    if (price.recurring) return price;
    productId = typeof price.product === "string" ? price.product : price.product.id;
  } else if (requested.startsWith("prod_")) {
    productId = requested;
  } else {
    return null;
  }

  const prices = await stripe.prices.list({
    product: productId,
    active: true,
    type: "recurring",
    limit: 100,
  });
  return prices.data.find((p) => p.recurring?.interval === "month") ?? prices.data[0] ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    const priceIdEnv = Deno.env.get("STRIPE_PRICE_ID");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not configured");
    if (!priceIdEnv) throw new Error("STRIPE_PRICE_ID is not configured");

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-02-24.acacia" });
    const price = await resolveProPrice(stripe, priceIdEnv);
    if (!price) throw new Error("No active recurring price found for STRIPE_PRICE_ID");

    const currency = price.currency.toLowerCase();
    const fractionDigits = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;

    const unitAmount =
      price.unit_amount != null
        ? price.unit_amount
        : price.unit_amount_decimal != null
          ? Math.round(Number(price.unit_amount_decimal))
          : null;

    const amount = unitAmount != null ? unitAmount / Math.pow(10, fractionDigits) : null;
    const label =
      amount != null
        ? new Intl.NumberFormat("en-US", {
            style: "currency",
            currency,
            minimumFractionDigits: amount % 1 === 0 ? 0 : fractionDigits,
            maximumFractionDigits: fractionDigits,
          }).format(amount)
        : null;

    return json({
      amount,
      currency,
      interval: price.recurring?.interval ?? "month",
      interval_count: price.recurring?.interval_count ?? 1,
      label,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load Pro price";
    return json({ error: message }, 400);
  }
});
