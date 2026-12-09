import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const leadSchema = z.object({
  name: z.string().max(200),
  phone: z.string().min(6).max(80),
  source: z.string().max(200),
  messenger: z.enum(['whatsapp', 'telegram', 'max']).optional(),
  message: z.string().max(3500).optional(),
  answers: z.record(z.string().max(40), z.string().max(300)).optional(),
  pageUrl: z.string().max(8192),
});

export type MakeLead = z.infer<typeof leadSchema>;

const buildLeadText = (payload: MakeLead) => {
  const lines: string[] = [];
  lines.push('🆕 Новая заявка с сайта РефЭкспресс');
  lines.push('');
  if (payload.source) lines.push(`Источник: ${payload.source}`);
  if (payload.name) lines.push(`Имя/тип: ${payload.name}`);
  if (payload.phone) lines.push(`Телефон: ${payload.phone}`);
  if (payload.messenger) lines.push(`Мессенджер: ${payload.messenger}`);
  if (payload.message) lines.push(`Сообщение: ${payload.message}`);
  if (payload.answers) {
    lines.push('');
    lines.push('Ответы квиза:');
    for (const [k, v] of Object.entries(payload.answers)) {
      lines.push(`• ${k}: ${v}`);
    }
  }
  return lines.join('\n');
};

export const sendMakeLead = createServerFn({ method: 'POST' })
  .inputValidator((data: MakeLead) => leadSchema.parse(data))
  .handler(async ({ data }) => {
    const url = process.env.MAKE_WEBHOOK_URL;
    if (!url) throw new Error('Make webhook is not configured');

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        submittedAt: new Date().toISOString(),
        text: buildLeadText(data),
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) throw new Error(`Make request failed (${response.status})`);
    return { ok: true };
  });
