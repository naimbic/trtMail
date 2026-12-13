import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { messages } from "@/db/schema";
import { classifyMessage, headerHintsFromRaw } from "@/lib/email/classify";

let lastRun = 0;

/**
 * Classifies inbound mails that were stored before categories existed, a small batch at a time
 * (header hints come from the stored raw mail). Safe to call often: it is throttled and idempotent.
 */
export async function backfillMessageCategories(env: CloudflareEnv, limit = 50, minIntervalMs = 15_000): Promise<number> {
	const now = Date.now();
	if (now - lastRun < minIntervalMs) return 0;
	lastRun = now;
	const db = getDb(env);
	const rows = await db
		.select({ id: messages.id, fromAddr: messages.fromAddr, subject: messages.subject, snippet: messages.snippet, rawR2Key: messages.rawR2Key })
		.from(messages)
		.where(and(eq(messages.direction, "inbound"), isNull(messages.category)))
		.limit(limit);
	for (const row of rows) {
		let headers: Record<string, string> = {};
		try {
			if (row.rawR2Key) {
				const raw = await env.BUCKET.get(row.rawR2Key);
				if (raw) headers = headerHintsFromRaw(new Uint8Array(await raw.arrayBuffer()));
			}
		} catch {
			/* classify from subject and sender only */
		}
		const category = classifyMessage({ from: row.fromAddr, subject: row.subject, text: row.snippet, headers });
		await db.update(messages).set({ category }).where(eq(messages.id, row.id));
	}
	return rows.length;
}
