import { createServerFn } from "@tanstack/react-start";
import { amoAttribution, campaignForSubmission, cleanCampaign, type Campaign } from "./campaign";

const AMO_FORM_ID = "1735910";
const AMO_FORM_HASH = "103ca50e57e1c0cf00fe542d12655e0d";
const AMO_PHONE_FIELD = "fields[80355_1][121429]";
const AMO_NOTE_FIELD = "fields[note_2]";

type LeadInput = { phone: string; comment?: string };
type LeadPayload = LeadInput & { campaign?: Campaign; pathname?: string };

export function sendAmoLead({ data }: { data: LeadInput }) {
  return submitAmoLead({
    data: {
      ...data,
      campaign: campaignForSubmission(),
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
    const { page, cookie } = amoAttribution(data.campaign, data.pathname);
    if (cookie) {
      body.append("ga", JSON.stringify({ ga: {}, utm: data.campaign, data_source: "form" }));
    }
    body.append(
      "user_origin",
      JSON.stringify({
        datetime: new Date().toString(),
        timezone: "UTC",
        referer: page,
      }),
    );

    const response = await fetch("https://forms.amocrm.ru/queue/add", {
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
