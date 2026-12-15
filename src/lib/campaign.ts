const UTM_NAMES = ["source", "medium", "campaign", "content", "term"] as const;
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

const DEAL_FIELD_IDS: Record<UtmName, number> = {
  source: 579109, medium: 579111, campaign: 579113, term: 579115, content: 579117,
};

export function addCampaignToForm(body: FormData, campaign: Campaign, pathname: string): string {
  const page = new URL("https://ref-express.site/");
  page.pathname = pathname;
  for (const name of UTM_NAMES) {
    const value = campaign[name];
    if (!value) continue;
    body.append("utm[" + name + "]", value);
    body.append("fields[" + DEAL_FIELD_IDS[name] + "_2]", value);
    page.searchParams.set("utm_" + name, value);
  }
  return page.href;
}
