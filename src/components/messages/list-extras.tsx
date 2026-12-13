"use client";

import { Image as ImageIcon, Megaphone, Package, ShieldAlert } from "lucide-react";
import dayjs from "dayjs";
import type { Message } from "@/hooks/types";

// ---------- time sections ----------

export type TimeBucket = { key: string; label: string };

/** "This evening", "Afternoon", "Yesterday"… so a long list can be skimmed by time of day. */
export function getTimeBucket(createdAt: string, pinned: boolean | undefined, now = dayjs()): TimeBucket {
	if (pinned) return { key: "pinned", label: "Pinned" };
	const date = dayjs(createdAt);
	if (date.isSame(now, "day")) {
		const hour = date.hour();
		if (hour < 12) return { key: "today-morning", label: "This morning" };
		if (hour < 18) return { key: "today-afternoon", label: "Afternoon" };
		return { key: "today-evening", label: "This evening" };
	}
	if (date.isSame(now.subtract(1, "day"), "day")) return { key: "yesterday", label: "Yesterday" };
	if (now.diff(date, "day") < 7) return { key: "week", label: "Earlier this week" };
	if (date.isSame(now, "month")) return { key: "month", label: "Earlier this month" };
	return { key: `m-${date.format("YYYY-MM")}`, label: date.format(date.isSame(now, "year") ? "MMMM" : "MMMM YYYY") };
}

// ---------- what a mail is about ----------

type BadgeKind = "photos" | "orders" | "security" | "news";

export function getBadgeKind(message: Pick<Message, "imageCount" | "category">): BadgeKind | null {
	if ((message.imageCount ?? 0) > 0) return "photos";
	if (message.category === "orders") return "orders";
	if (message.category === "security") return "security";
	if (message.category === "promotions") return "news";
	return null;
}

const BADGES: Record<BadgeKind, { label: string; Icon: typeof Package; tone: string }> = {
	photos: { label: "Photos", Icon: ImageIcon, tone: "text-emerald-600" },
	orders: { label: "Order", Icon: Package, tone: "text-blue-600" },
	security: { label: "Security alert", Icon: ShieldAlert, tone: "text-rose-600" },
	news: { label: "Newsletter or announcement", Icon: Megaphone, tone: "text-violet-600" },
};

/** Small round icon pinned to the corner of the sender avatar. */
export function SenderBadge({ kind }: { kind: BadgeKind }) {
	const { label, Icon, tone } = BADGES[kind];
	return (
		<span
			title={label}
			className={`absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white shadow ring-1 ring-slate-900/10 ${tone}`}
		>
			<Icon className="h-2.5 w-2.5" strokeWidth={2.4} aria-label={label} />
		</span>
	);
}

// ---------- right-hand tiles ----------

/** First photo of the mail, with a count when there are more. */
export function PhotoThumb({ message }: { message: Pick<Message, "id" | "imageCount" | "previewAttachmentId"> }) {
	if (!message.previewAttachmentId) return null;
	const count = message.imageCount ?? 1;
	return (
		<span className="relative block h-14 w-14 shrink-0 md:h-16 md:w-16">
			{/* eslint-disable-next-line @next/next/no-img-element */}
			<img
				src={`/api/messages/${message.id}/attachments/${message.previewAttachmentId}?preview=1`}
				alt=""
				loading="lazy"
				className="h-full w-full rounded-2xl bg-slate-100 object-cover shadow-sm ring-1 ring-slate-900/5"
			/>
			{count > 1 && (
				<span className="absolute -bottom-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-900 px-1 text-[11px] font-semibold text-white ring-2 ring-white">
					{count}
				</span>
			)}
		</span>
	);
}

/** Tiny calendar tile with the delivery date found in an order mail. */
export function DeliveryCalendar({ date }: { date: string }) {
	const parsed = dayjs(date);
	if (!parsed.isValid()) return null;
	return (
		<span
			title={`Delivery ${parsed.format("dddd, MMMM D")}`}
			className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100 md:h-16 md:w-16"
		>
			<span className="text-[10px] font-semibold uppercase leading-none tracking-wide">{parsed.format("ddd")}</span>
			<span className="text-xl font-semibold leading-tight">{parsed.format("D")}</span>
		</span>
	);
}

export function TimeSectionHeader({ label }: { label: string }) {
	return <h3 className="px-4 pb-1.5 pt-1 text-[13px] font-medium text-slate-500 md:px-5">{label}</h3>;
}
