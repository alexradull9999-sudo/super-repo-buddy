import { createServerFn } from "@tanstack/react-start";
import { amoAttribution, campaignForSubmission, cleanCampaign, type Campaign } from "./campaign";

const AMO_FORM_ID = "1735910";
const AMO_FORM_HASH = "103ca50e57e1c0cf00fe542d12655e0d";
const AMO_PHONE_FIELD = "fields[80355_1][121429]";
const AMO_NOTE_FIELD = "fields[note_2]";

function readRoistatVisit(): string {
  try {
    const sdk = (window as Window & { roistat?: { getVisit?: () => unknown } }).roistat;
    const value = String(sdk?.getVisit?.() ?? "");
    if (/^[1-9]\d{0,19}$/.test(value)) return value;
  } catch {
    // The counter may still be loading.
  }
  try {
    return document.cookie.match(/(?:^|;\s*)roistat_visit=([1-9]\d{0,19})(?:;|$)/)?.[1] || "";
  } catch {
    return "";
  }
}

type LeadInput = { phone: string; comment?: string };
type LeadPayload = LeadInput & { campaign?: Campaign; pathname?: string; roistatVisit?: string };

export function sendAmoLead({ data }: { data: LeadInput }) {
  return submitAmoLead({
    data: {
      ...data,
      campaign: campaignForSubmission(),
      roistatVisit: readRoistatVisit(),
      pathname: typeof window === "undefined" ? "/" : window.location.pathname,
    },
  });
}

const submitAmoLead = createServerFn({ method: "POST" })
  .inputValidator((data: LeadPayload) => {
    if (!data || typeof data.phone !== "string" || data.phone.trim().length < 5) {
      throw new Error("phone is required");
    }
    return {
      phone: data.phone.trim().slice(0, 40),
      campaign: cleanCampaign(data.campaign),
      roistatVisit: typeof data.roistatVisit === "string" && /^[1-9]\d{0,19}$/.test(data.roistatVisit) ? data.roistatVisit : "",
      pathname: typeof data.pathname === "string" ? data.pathname.slice(0, 1024) : "/",
      comment: (data.comment ?? "").toString().slice(0, 1000),
    };
  })
  .handler(async ({ data }) => {
    const body = new FormData();
    body.append("form_id", AMO_FORM_ID);
    body.append("hash", AMO_FORM_HASH);
    body.append(AMO_PHONE_FIELD, data.phone);
    body.append(AMO_NOTE_FIELD, data.comment);
    if (data.roistatVisit) {
      body.set("fields[579125_2]", data.roistatVisit);
      body.set("fields[634017_2]", JSON.stringify({
        ga: { roistat: data.roistatVisit },
        utm: data.campaign,
        data_source: "form",
      }));
    }
    const { page, cookie } = amoAttribution(data.campaign, data.pathname, data.roistatVisit);
    body.append(
      "user_origin",
      JSON.stringify({
        datetime: new Date().toString(),
        timezone: "UTC",
        referer: page,
      }),
    );

    const response = await fetch("https://forms.amo-forms.ru/queue/add", {
      method: "POST",
      headers: cookie ? { Cookie: cookie } : undefined,
      body,
    });

    const text = await response.text();
    if (!response.ok) {
      console.error(`amoCRM form failed [${response.status}]: ${text}`);
      throw new Error(`amoCRM request failed [${response.status}]`);
    }

    return { ok: true, response: text };
  });
