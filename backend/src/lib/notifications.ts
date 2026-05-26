import { pool } from '../db/client';

export async function notify(
  organizationId: string,
  userId: string,
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  await pool.query(
    'INSERT INTO notifications (organization_id, user_id, title, body, data) VALUES ($1, $2, $3, $4, $5)',
    [organizationId, userId, title, body, data ? JSON.stringify(data) : null],
  );

  if (process.env.NODE_ENV !== 'production') {
    console.log(`[PUSH → ${userId}] ${title}: ${body}`);
    return;
  }
  // TODO: integrate Firebase FCM using push_tokens table
}

export async function notifyMany(
  organizationId: string,
  userIds: string[],
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  await Promise.all(userIds.map((id) => notify(organizationId, id, title, body, data)));
}
