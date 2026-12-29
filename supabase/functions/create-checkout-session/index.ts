import Stripe from "npm:stripe@17.7.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function resolveRecurringPriceId(stripe: Stripe, requested: string): Promise<string> {
  let productId: string | undefined;
  let currency = "usd";
  let unitAmount = 800;

  if (requested.startsWith("price_")) {
    const price = await stripe.prices.retrieve(requested);
    if (price.recurring) return price.id;
    productId = typeof price.product === "string" ? price.product : price.product.id;
    currency = price.currency;
    if (price.unit_amount != null) unitAmount = price.unit_amount;
  } else if (requested.startsWith("prod_")) {
    productId = requested;
  }

  if (productId) {
    const prices = await stripe.prices.list({
      product: productId,
      active: true,
      type: "recurring",
      limit: 100,
    });
    const match = prices.data.find((p) => p.recurring?.interval === "month") ?? prices.data[0];
    if (match) return match.id;

    try {
      const created = await stripe.prices.create({
        product: productId,
        currency,
        unit_amount: unitAmount,
        recurring: { interval: "month" },
      });
      return created.id;
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(
        `No recurring monthly price exists on this product and it could not be created (${detail}). Create a recurring monthly price in Stripe Dashboard → Products and set STRIPE_PRICE_ID to that price ID.`
      );
    }
  }

  throw new Error(
    "STRIPE_PRICE_ID is invalid. Set it to a Stripe price ID (price_...) or product ID (prod_...)."
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = (await req.json().catch(() => ({}))) as { siteUrl?: unknown };
    const requestedSiteUrl =
      typeof body.siteUrl === "string" && /^https:\/\/[^/\s]+/i.test(body.siteUrl)
        ? body.siteUrl.replace(/\/+$/, "")
        : "";
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    const priceIdEnv = Deno.env.get("STRIPE_PRICE_ID");
    const siteUrl = (Deno.env.get("SITE_URL") || requestedSiteUrl || req.headers.get("origin") || "http://localhost:5173").replace(/\/+$/, "");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not configured");
    if (!priceIdEnv) throw new Error("STRIPE_PRICE_ID is not configured");

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Missing Authorization header" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user) return json({ error: "Unauthorized" }, 401);
    const user = userData.user;

    const stripe = new Stripe(stripeKey, {
      apiVersion: "2025-02-24.acacia",
    });
    const priceId = await resolveRecurringPriceId(stripe, priceIdEnv);

    // find/create customer
    const { data: subRow } = await admin
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();

    let customerId = subRow?.stripe_customer_id as string | null | undefined;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email || undefined,
        metadata: { supabase_user_id: user.id },
      });
      customerId = customer.id;
      await admin.from("subscriptions").upsert({
        user_id: user.id,
        stripe_customer_id: customerId,
        plan: "free",
        status: "active",
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${siteUrl}/settings?billing=success`,
      cancel_url: `${siteUrl}/pricing?billing=cancelled`,
      allow_promotion_codes: true,
      subscription_data: {
        metadata: { supabase_user_id: user.id },
      },
      metadata: { supabase_user_id: user.id },
    });

    return json({ url: session.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Checkout failed";
    return json({ error: message }, 400);
  }
});
