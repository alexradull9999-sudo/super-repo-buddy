const UTM_NAMES = ["source", "medium", "content", "campaign", "term"] as const;
type UtmName = (typeof UTM_NAMES)[number];
export type Campaign = Partial<Record<UtmName, string>>;

const STORAGE_KEY = "refexpress.campaign.v1";
let activeCampaign: Campaign | undefined;

export function cleanCampaign(input: unknown): Campaign {
  const result: Campaign = {};
  if (!input || typeof input !== "object") return result;
  for (const name of UTM_NAMES) {
    const value = (input as Record<string, unknown>)[name];
    if (typeof value === "string" && value.trim()) result[name] = value.trim().slice(0, 255);
  }
  return result;
}

export function captureCampaign(search: string): void {
  const params = new URLSearchParams(search);
  const incoming = cleanCampaign(Object.fromEntries(UTM_NAMES.map(name => [name, params.get("utm_" + name)])));
  if (!Object.keys(incoming).length) return;
  activeCampaign = incoming;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(incoming));
  } catch {
    // Keep the campaign in memory when the browser disables storage.
  }
}

export function campaignForSubmission(): Campaign {
  if (typeof window === "undefined") return {};
  captureCampaign(window.location.search);
  if (activeCampaign) return activeCampaign;
  try {
    return cleanCampaign(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || "{}"));
  } catch {
    return {};
  }
}

export function amoAttribution(
  campaign: Campaign,
  pathname: string,
  visit = "",
  origin: "https://ref-express.site/" | "https://refexpress.pro/" = "https://ref-express.site/",
) {
  const page = new URL(origin);
  page.pathname = pathname;
  const tags: Record<string, string>[] = [];
  for (const name of UTM_NAMES) {
    const value = campaign[name];
    if (!value) continue;
    page.searchParams.set("utm_" + name, value);
    tags.push({ ["UTM_" + name.toUpperCase()]: value });
  }
  if (/^[1-9]\d{0,19}$/.test(visit)) tags.push({ ROISTAT: visit });
  // The native amoForms client encodes tracking fields in the utm cookie.
  const cookie = tags.length ? "utm=" + encodeURIComponent(JSON.stringify(tags)) : "";
  return { page: page.href, cookie };
}
