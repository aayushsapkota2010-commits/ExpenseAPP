import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function parseJson(text: string) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('AI returned an invalid JSON response')
  return JSON.parse(cleaned.slice(start, end + 1))
}

async function authenticate(req: Request) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || ''
  if (!token) throw new Error('Missing Authorization header')

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anonKey) throw new Error('Supabase is not configured')

  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data, error } = await client.auth.getUser(token)
  if (error || !data.user) throw new Error('Unauthorized')
  return data.user
}

function adminClient() {
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) throw new Error('Supabase service role is not configured')
  return createClient(url, serviceKey, { auth: { persistSession: false } })
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  image?: { mediaType: string; base64: string }
): Promise<string> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in Supabase.");
  }

  const userParts: Array<Record<string, unknown>> = [{ text: userPrompt }];
  if (image?.base64) {
    userParts.push({ inlineData: { mimeType: image.mediaType, data: image.base64 } });
  }

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: userParts,
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 4096,
        },
      }),
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();

    throw new Error(
      `Gemini request failed (${response.status}): ${errorBody}`
    );
  }

  const result = await response.json();

  const generatedText =
    result.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("");

  if (!generatedText) {
    throw new Error("Gemini returned an empty response.");
  }

  return generatedText;
}

async function loadContext(admin: ReturnType<typeof adminClient>, householdId: string, userId: string) {
  const { data: membership } = await admin
    .from('household_members')
    .select('role')
    .eq('household_id', householdId)
    .eq('user_id', userId)
    .maybeSingle()
  if (!membership) throw new Error('You are not a member of this household')

  const { data: household } = await admin
    .from('households')
    .select('name, currency_code')
    .eq('id', householdId)
    .maybeSingle()

  const since = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const { data: expenseRows } = await admin
    .from('expenses')
    .select('id, description, amount, amount_base, currency_code, expense_date, category_id, categories(name)')
    .eq('household_id', householdId)
    .gte('expense_date', since)
    .order('expense_date', { ascending: false })
    .limit(300)

  const { data: budgetRows } = await admin
    .from('budgets')
    .select('amount, period_start, period_end, category_id, categories(name)')
    .eq('household_id', householdId)
    .limit(60)

  const expenses = (expenseRows || []).map((e: any) => ({
    id: e.id,
    date: e.expense_date,
    description: String(e.description || '').slice(0, 80),
    amount: Number(e.amount_base ?? e.amount ?? 0),
    category: e.categories?.name || 'Uncategorized',
  }))

  const budgets = (budgetRows || []).map((b: any) => ({
    amount: Number(b.amount ?? 0),
    period_start: b.period_start,
    period_end: b.period_end,
    category: b.categories?.name || 'Overall',
  }))

  return {
    currency: household?.currency_code || 'USD',
    expenses,
    budgets,
  }
}

function number(value: unknown, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

async function requirePro(userId: string) {
  const admin = adminClient()
  const { data: sub } = await admin
    .from('subscriptions')
    .select('plan, status')
    .eq('user_id', userId)
    .maybeSingle()
  const isPro = sub?.plan === 'pro' && (sub?.status === 'active' || sub?.status === 'trialing')
  if (!isPro) throw new Error('AI features require a Pro subscription')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const user = await authenticate(req)
    await requirePro(user.id)
    const body = await req.json()
    const action = String(body?.action || 'scan')
    const householdId = String(body?.householdId || '')

    if (action === 'ocr') {
      const imageBase64 = String(body?.imageBase64 || '')
      const mediaType = String(body?.mediaType || '')
      if (!/^image\/(jpeg|jpg|png|webp|heic)$/i.test(mediaType)) {
        throw new Error('Receipt OCR supports JPG, PNG, WEBP, and HEIC images')
      }
      if (!imageBase64 || imageBase64.length > 14_000_000) {
        throw new Error('Receipt image is empty or too large (max 10 MB)')
      }

      const content = await callGemini(
        'Extract receipt fields. Reply ONLY with JSON: {"merchant":"","amount":0,"date":"YYYY-MM-DD","currency":"USD","category":"","notes":""}. Use ISO currency codes. Use null for unknown fields. Do not invent values.',
        'Extract the merchant, total amount, date, currency, and a likely expense category from this receipt.',
        { mediaType, base64: imageBase64 }
      )

      return json(parseJson(content))
    }

    if (!householdId) throw new Error('householdId is required')

    const admin = adminClient()
    const context = await loadContext(admin, householdId, user.id)
    const contextJson = JSON.stringify(context)

    if (action === 'chat') {
      const question = String(body?.question || '').trim().slice(0, 1000)
      if (!question) throw new Error('question is required')

      const content = await callGemini(
        `You are a concise financial coach. Answer in plain text, no markdown, under 120 words. All amounts use ${context.currency}. Base every claim only on the provided data. If the data is insufficient, say so. Data: ${contextJson}`,
        question
      )

      return json({ text: content.trim() || 'I could not generate a reply. Please try again.' })
    }

    if (action !== 'scan') throw new Error('Unknown action')

    const content = await callGemini(
      'You are a financial analyst. Analyze the household data and reply ONLY with JSON: {"insights":[{"title":"","description":"","insight_type":"","severity":"info|warning|critical","amount_impact":0}],"flags":[{"expense_id":"","reason":"","confidence_score":0.8,"suggested_action":"review","alternative_amount":0}],"recs":[{"title":"","description":"","recommendation_type":"","potential_savings":0}]}. Use at most 5 of each. insight_type must be one of category_trend, spending_pattern, comparison, budget. recommendation_type must be one of budget_adjustment, behavioral, planning. Keep descriptions under 220 characters. Use the provided currency. For flags, expense_id must be one of the provided expense ids or null.',
      contextJson
    )

    const result = parseJson(content)
    const validExpenseIds = new Set(context.expenses.map((e: any) => e.id))

    return json({
      insights: Array.isArray(result.insights)
        ? result.insights.slice(0, 5).map((i: any) => ({
            title: String(i.title || 'Spending insight').slice(0, 140),
            description: String(i.description || '').slice(0, 400),
            insight_type: String(i.insight_type || 'spending_pattern'),
            severity: ['info', 'warning', 'critical'].includes(i.severity) ? i.severity : 'info',
            amount_impact: Math.max(0, number(i.amount_impact)),
          }))
        : [],
      flags: Array.isArray(result.flags)
        ? result.flags.slice(0, 5).map((f: any) => ({
            expense_id: validExpenseIds.has(f.expense_id) ? f.expense_id : null,
            reason: String(f.reason || 'Unusual spending').slice(0, 300),
            confidence_score: Math.min(1, Math.max(0, number(f.confidence_score, 0.7))),
            suggested_action: f.suggested_action ? String(f.suggested_action).slice(0, 40) : null,
            alternative_amount: f.alternative_amount == null ? null : Math.max(0, number(f.alternative_amount)),
          }))
        : [],
      recs: Array.isArray(result.recs)
        ? result.recs.slice(0, 5).map((r: any) => ({
            title: String(r.title || 'Savings tip').slice(0, 140),
            description: String(r.description || '').slice(0, 400),
            recommendation_type: String(r.recommendation_type || 'behavioral'),
            potential_savings: Math.max(0, number(r.potential_savings)),
          }))
        : [],
      currency: context.currency,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI request failed'
    return json({ error: message }, message.includes('Unauthorized') ? 401 : 400)
  }
})
