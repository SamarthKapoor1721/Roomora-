import { z } from 'zod';

export function emailSender(address: string | undefined) {
  const key = process.env.BREVO_API_KEY?.trim();
  const sender = z.string().email().safeParse(address?.trim());
  return key && sender.success ? { key, from: sender.data } : null;
}

export async function sendTransactionalEmail(
  config: { key: string; from: string }, email: string, subject: string, textContent: string,
) {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': config.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: { name: 'Roomora', email: config.from }, to: [{ email }], subject, textContent }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Transactional email provider rejected the request');
}
