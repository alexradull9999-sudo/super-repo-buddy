import { z } from "zod";
import { amoAttribution, cleanCampaign } from "./campaign";

const wholesaleOrigins = new Set(["https://refexpress.pro", "https://www.refexpress.pro"]);
const input = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(10).max(45),
  note: z.string().max(10000),
  utm: z.record(z.string(), z.string().max(255)).optional(),
  roistatVisit: z.string().regex(/^(?:[1-9]\d{0,19})?$/).optional(),
});

export async function handleWholesaleLead(request: Request): Promise<Response> {
  const origin = request.headers.get("Origin") || "";
  if (!wholesaleOrigins.has(origin)) return new Response(null, { status: 403 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return new Response(null, { status: 405, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 415, headers });
  }

  const payload = input.safeParse(await request.json().catch(() => null));
  if (!payload.success) return new Response(null, { status: 400, headers });
  const { name, phone, note, utm, roistatVisit = "" } = payload.data;
  const digits = phone.replace(/\D/g, "");
  if (!/^[78]\d{10}$/.test(digits)) return new Response(null, { status: 400, headers });
  const campaign = cleanCampaign(Object.fromEntries(
    Object.entries(utm || {}).filter(([key]) => key.startsWith("utm_")).map(([key, value]) => [key.slice(4), value])
  ));
  const { page, cookie } = amoAttribution(campaign, "/", roistatVisit, "https://refexpress.pro/");
  const body = new FormData();
  body.set("form_id", "1738822");
  body.set("hash", "969aa3bef6e04f014b60e571318e2b69");
  body.set("fields[name_1]", name);
  body.set("fields[80355_1][121429]", "+7" + digits.slice(1));
  body.set("fields[note_2]", note);
  body.set("user_origin", JSON.stringify({ datetime: new Date().toISOString(), referer: page, location: page }));
  body.set("fields[634017_2]", JSON.stringify({ ga: {}, utm: campaign, data_source: "form" }));
  if (roistatVisit) body.set("fields[579125_2]", roistatVisit);
  try {
    const response = await fetch("https://forms.amo-forms.ru/queue/add", {
      method: "POST", body, headers: cookie ? { Cookie: cookie } : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json().catch(() => null);
    if (response.ok && result?.error_code === 0) return Response.json({ success: true }, { headers });
  } catch {
    // Do not repeat an ambiguous submission.
  }
  return Response.json({ success: false }, { status: 502, headers });
}
