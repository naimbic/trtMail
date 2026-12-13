import { NextResponse } from "next/server";
import { eq, desc, and, like, or, count, isNull, inArray, lte, gt, gte, exists, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { getEnv } from "@/lib/cloudflare";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getDb } from "@/db";
import { messages, messageAttachments } from "@/db/schema";
import { getContactDisplayNameMap } from "@/lib/contacts/service";
import { normalizeEmailAddress } from "@/lib/email/address";
import { buildSnippet } from "@/lib/email/parse";
import { getMailboxAccessLevel, listAccessibleMailboxes } from "@/lib/mailboxes/access";
import { backfillMessageCategories } from "@/lib/email/category-backfill";
import { extractDeliveryDate } from "@/lib/email/classify";

export async function GET(request: Request) {
	const env = getEnv();
	const user = await getCurrentUser(env, request);
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const url = new URL(request.url);
	const direction = url.searchParams.get("direction");
	const mailboxId = url.searchParams.get("mailboxId");
	const folderId = url.searchParams.get("folderId");
	const status = url.searchParams.get("status");
	const query = url.searchParams.get("q")?.trim();
	const title = url.searchParams.get("title")?.trim();
	const read = url.searchParams.get("read");
	const starred = url.searchParams.get("starred");
	const snoozed = url.searchParams.get("snoozed");
	const limit = Math.min(Number(url.searchParams.get("limit") ?? 50), 100);
	const offset = Math.max(Number(url.searchParams.get("offset") ?? 0), 0);

	const db = getDb(env);
	// Mails stored before categories existed are classified in small batches as the list is used.
	void backfillMessageCategories(env, 40).catch(() => {});
	const accessibleMailboxes = await listAccessibleMailboxes(db, user);
	const accessibleMailboxIds = accessibleMailboxes.map((mailbox) => mailbox.id);
	const conditions: SQL[] = [];
	if (mailboxId) {
		const access = await getMailboxAccessLevel(db, user, mailboxId);
		if (!access?.canRead) {
			return NextResponse.json({ error: "Mailbox not found" }, { status: 404 });
		}
		conditions.push(eq(messages.mailboxId, mailboxId));
	} else if (accessibleMailboxIds.length > 0) {
		conditions.push(inArray(messages.mailboxId, accessibleMailboxIds));
	} else {
		conditions.push(eq(messages.userId, user.id));
	}
	if (direction === "inbound" || direction === "outbound") {
		conditions.push(eq(messages.direction, direction));
	}
	if (folderId) {
		conditions.push(eq(messages.folderId, folderId));
	}
	if (status) {
		conditions.push(eq(messages.status, status));
	}
	if (status === "received" && !folderId) {
		conditions.push(isNull(messages.folderId));
		conditions.push(or(isNull(messages.snoozedUntil), lte(messages.snoozedUntil, new Date()))!);
	}
	if (starred === "true") {
		conditions.push(eq(messages.starred, true));
	}
	if (snoozed === "true") {
		conditions.push(eq(messages.status, "received"));
		conditions.push(isNull(messages.folderId));
		conditions.push(gt(messages.snoozedUntil, new Date()));
	}
	if (read === "read") {
		conditions.push(eq(messages.read, true));
	}
	if (read === "unread") {
		conditions.push(eq(messages.read, false));
	}
	if (query) {
		// Gmail-style operators: from: to: subject: has:attachment is:unread|read|starred
		// before:YYYY-MM-DD after:YYYY-MM-DD  — anything left over is a broad text match.
		const ops: Array<{ k: string; v: string }> = [];
		const freeText = query
			.replace(/(\w+):(?:"([^"]*)"|(\S+))/g, (_m, k: string, quoted?: string, bare?: string) => {
				ops.push({ k: k.toLowerCase(), v: (quoted ?? bare ?? "").trim() });
				return " ";
			})
			.trim();

		for (const { k, v } of ops) {
			if (!v && k !== "has" && k !== "is") continue;
			const p = `%${v}%`;
			if (k === "from") conditions.push(like(messages.fromAddr, p));
			else if (k === "to") conditions.push(like(messages.toAddr, p));
			else if (k === "cc") conditions.push(like(messages.ccAddr, p));
			else if (k === "subject") conditions.push(like(messages.subject, p));
			else if (k === "has" && v === "attachment")
				conditions.push(
					exists(db.select({ x: messageAttachments.id }).from(messageAttachments).where(eq(messageAttachments.messageId, messages.id))),
				);
			else if (k === "is" && v === "unread") conditions.push(eq(messages.read, false));
			else if (k === "is" && v === "read") conditions.push(eq(messages.read, true));
			else if (k === "is" && v === "starred") conditions.push(eq(messages.starred, true));
			else if ((k === "after" || k === "since") && !Number.isNaN(Date.parse(v)))
				conditions.push(gte(messages.createdAt, new Date(v)));
			else if ((k === "before" || k === "until") && !Number.isNaN(Date.parse(v)))
				conditions.push(lte(messages.createdAt, new Date(v)));
		}

		if (freeText) {
			const pattern = `%${freeText}%`;
			const queryCondition = or(
				like(messages.fromAddr, pattern),
				like(messages.toAddr, pattern),
				like(messages.subject, pattern),
				like(messages.snippet, pattern),
			);
			if (queryCondition) conditions.push(queryCondition);
		}
	}
	if (title) {
		conditions.push(like(messages.subject, `%${title}%`));
	}
	const where = and(...conditions);

	const groupBySender = url.searchParams.get("group") === "sender" && status !== "draft";
	let total = 0;
	let rows: Array<typeof messages.$inferSelect>;
	if (groupBySender) {
		// Pagination counts sender groups (not individual emails), so a page always holds `limit` rows.
		const addressColumn = direction === "outbound" ? messages.toAddr : messages.fromAddr;
		const senderKey = sql<string>`coalesce(nullif(lower(case when instr(${addressColumn}, '<') > 0 and instr(${addressColumn}, '>') > instr(${addressColumn}, '<') then substr(${addressColumn}, instr(${addressColumn}, '<') + 1, instr(${addressColumn}, '>') - instr(${addressColumn}, '<') - 1) else trim(${addressColumn}) end), ''), ${messages.id})`;
		const [groupTotal] = await db
			.select({ total: sql<number>`count(distinct ${senderKey})` })
			.from(messages)
			.where(where);
		total = Number(groupTotal?.total ?? 0);
		const groups = await db
			.select({ key: senderKey })
			.from(messages)
			.where(where)
			.groupBy(senderKey)
			.orderBy(sql`max(${messages.pinned}) desc`, sql`max(${messages.createdAt}) desc`)
			.limit(limit)
			.offset(offset);
		const keys = groups.map((group) => group.key);
		const groupRows = keys.length
			? await db
					.select()
					.from(messages)
					.where(and(where, inArray(senderKey, keys)))
					.orderBy(desc(messages.pinned), desc(messages.createdAt))
					.limit(2000)
			: [];
		const order = new Map(keys.map((key, index) => [key, index]));
		const keyOf = (message: typeof messages.$inferSelect) => {
			const address = (direction === "outbound" ? message.toAddr : message.fromAddr) ?? "";
			const match = address.match(/<([^>]*)>/);
			return ((match ? match[1] : address).trim().toLowerCase()) || message.id;
		};
		rows = groupRows
			.map((message, index) => ({ message, index, group: order.get(keyOf(message)) ?? Number.MAX_SAFE_INTEGER }))
			.sort((a, b) => a.group - b.group || a.index - b.index)
			.map((entry) => entry.message);
	} else {
		const [totalRow] = await db.select({ total: count() }).from(messages).where(where);
		total = totalRow?.total ?? 0;
		rows = await db
			.select()
			.from(messages)
			.where(where)
			.orderBy(desc(messages.pinned), desc(messages.createdAt))
			.limit(limit)
			.offset(offset);
	}
	const mailboxNameMap = new Map(
		accessibleMailboxes.map((mailbox) => [
			mailbox.id,
			mailbox.displayName ?? mailbox.localPart,
		]),
	);
	const contactMapsByUserId = new Map(
		await Promise.all(
			Array.from(new Set(rows.map((message) => message.userId))).map(async (userId) => [
				userId,
				await getContactDisplayNameMap(
					env,
					userId,
					rows
						.filter((message) => message.userId === userId)
						.flatMap((message) => [message.fromAddr, message.toAddr]),
				),
			] as const),
		),
	);
	const rowIds = rows.map((message) => message.id);
	const attachmentRows = rowIds.length
		? await db
				.select({
					id: messageAttachments.id,
					messageId: messageAttachments.messageId,
					contentType: messageAttachments.contentType,
					disposition: messageAttachments.disposition,
					size: messageAttachments.size,
				})
				.from(messageAttachments)
				.where(inArray(messageAttachments.messageId, rowIds))
		: [];
	const withAttachments = new Set(attachmentRows.map((row) => row.messageId));
	// Photos worth showing in the list: real image attachments (not tiny inline logos or tracking pixels).
	const photosByMessage = new Map<string, string[]>();
	for (const row of attachmentRows) {
		const isPhoto = row.contentType.startsWith("image/") && row.contentType !== "image/svg+xml" && (row.disposition === "attachment" || row.size >= 15_000);
		if (!isPhoto) continue;
		const list = photosByMessage.get(row.messageId) ?? [];
		list.push(row.id);
		photosByMessage.set(row.messageId, list);
	}

	const enrichedRows = rows.map(({ rawR2Key: _rawR2Key, trackingToken: _trackingToken, ...message }) => {
		const contactMap = contactMapsByUserId.get(message.userId);
		const accountName = message.mailboxId ? mailboxNameMap.get(message.mailboxId) : null;
		return {
			...message,
			hasAttachments: withAttachments.has(message.id),
			imageCount: photosByMessage.get(message.id)?.length ?? 0,
			previewAttachmentId: photosByMessage.get(message.id)?.[0] ?? null,
			deliveryDate:
				message.category === "orders"
					? extractDeliveryDate(`${message.subject ?? ""}. ${message.snippet ?? ""}. ${message.textBody ?? ""}`, message.createdAt)
					: null,
			snippet: buildSnippet(message.textBody, message.htmlBody) || message.snippet,
			fromContactName:
				(message.direction === "outbound" ? accountName : null) ??
				contactMap?.get(normalizeEmailAddress(message.fromAddr)) ??
				null,
			toContactName: contactMap?.get(normalizeEmailAddress(message.toAddr)) ?? null,
		};
	});

	return NextResponse.json({ messages: enrichedRows, total, limit, offset });
}
