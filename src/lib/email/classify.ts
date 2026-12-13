/**
 * Inbox categories used by the redesigned list: bulk mail is stacked into a "Promotions" card,
 * and orders / security mails get a small badge on the sender icon.
 * Rules are deliberately conservative: real conversations must never be hidden from the main list.
 */
export type MessageCategory = "primary" | "promotions" | "orders" | "security";

export type ClassifyInput = {
	from?: string | null;
	subject?: string | null;
	text?: string | null;
	/** Lower-cased header names. */
	headers?: Record<string, string> | null;
};

const SECURITY = /(security alert|sign[- ]?in|signed in|new (device|login)|verification code|verify your|password (reset|changed)|reset your password|two[- ]factor|2fa|one[- ]time (code|password)|suspicious|code de v[ée]rification|mot de passe|nouvelle connexion|alerte de s[ée]curit[ée]|connexion inhabituelle|authentif)/i;
const ORDERS = /(order (confirmation|#|number|has|is)|your order|has shipped|shipping confirmation|tracking number|out for delivery|delivery (date|update|scheduled)|will arrive|arriving|delivered|receipt|invoice|payment received|commande|exp[ée]di|livraison|colis|facture|re[çc]u de paiement)/i;
const PROMO_SUBJECT = /(\d{1,2} ?% ?off|% de r[ée]duction|\bsale\b|discount|coupon|promo(tion)?\b|special offer|offre sp[ée]ciale|limited[- ]time|free shipping|flash sale|deal of|newsletter|webinar|masterclass|black friday|cyber monday|don'?t miss|ne manquez pas|d[ée]couvrez|soldes)/i;
const PROMO_SENDER = /(newsletter|marketing|promo|offers?|deals?|campaign|mailer|news@|noreply@.*(shop|store)|@(e|em|mail|email|news|go)\.[a-z0-9-]+\.)/i;
const BULK_HEADERS = ["list-unsubscribe", "list-id", "x-campaign", "x-campaignid", "x-mailchimp-id", "x-mailgun-tag", "x-sg-eid", "x-mandrill-user", "x-mc-user", "x-sendgrid-id", "x-klaviyo-id", "x-hubspot-sender-id"];

export function classifyMessage(input: ClassifyInput): MessageCategory {
	const subject = input.subject ?? "";
	const from = input.from ?? "";
	const text = (input.text ?? "").slice(0, 600);
	const headers = input.headers ?? {};
	const precedence = (headers["precedence"] ?? "").toLowerCase();
	const bulk = BULK_HEADERS.some((name) => name in headers) || /^(bulk|list|junk)$/.test(precedence);

	if (SECURITY.test(subject) && !PROMO_SUBJECT.test(subject)) return "security";
	if (ORDERS.test(subject) || (ORDERS.test(text) && /(order|commande|tracking|livraison)/i.test(subject))) return bulk && PROMO_SUBJECT.test(subject) ? "promotions" : "orders";
	if (bulk && (PROMO_SUBJECT.test(subject) || PROMO_SENDER.test(from) || /unsubscribe|d[ée]sabonner|d[ée]sinscri/i.test(text))) return "promotions";
	if (PROMO_SUBJECT.test(subject) && PROMO_SENDER.test(from)) return "promotions";
	if (bulk && !/^(re|fw|fwd|tr)\s*:/i.test(subject) && /(no-?reply|do-?not-?reply|mailer|notifications?@|news)/i.test(from)) return "promotions";
	return "primary";
}

/** Header hints from the raw RFC 822 text (only the header block is looked at). */
export function headerHintsFromRaw(raw: Uint8Array): Record<string, string> {
	const head = new TextDecoder("utf-8", { fatal: false }).decode(raw.subarray(0, Math.min(raw.length, 32_000)));
	const block = head.split(/\r?\n\r?\n/, 1)[0].replace(/\r?\n[ \t]+/g, " ");
	const hints: Record<string, string> = {};
	for (const line of block.split(/\r?\n/)) {
		const match = /^([A-Za-z0-9-]+):\s*(.*)$/.exec(line);
		if (match) hints[match[1].toLowerCase()] = match[2];
	}
	return hints;
}

const MONTHS: Record<string, number> = {
	jan: 0, january: 0, janvier: 0, janv: 0, feb: 1, february: 1, fév: 1, fevrier: 1, février: 1, mar: 2, march: 2, mars: 2, apr: 3, april: 3, avr: 3, avril: 3, may: 4, mai: 4,
	jun: 5, june: 5, juin: 5, jul: 6, july: 6, juil: 6, juillet: 6, aug: 7, august: 7, aout: 7, août: 7, sep: 8, sept: 8, september: 8, septembre: 8,
	oct: 9, october: 9, octobre: 9, nov: 10, november: 10, novembre: 10, dec: 11, december: 11, déc: 11, decembre: 11, décembre: 11,
};
const DATE_AFTER_KEYWORD = /(?:deliver(?:y|ed|ing)?|arriv(?:e|es|ing|al)|livraison|livr[ée]e?|estim[ée]e?)[^.\n]{0,40}?(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:(\d{1,2})(?:st|nd|rd|th)?\s+([a-zéûô]{3,9})\.?|([a-zéûô]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?)/i;

/** Estimated delivery date written in an order mail ("arriving Tue, Dec 14", "livraison le 14 décembre"), as YYYY-MM-DD. */
export function extractDeliveryDate(text: string | null | undefined, reference: Date): string | null {
	const match = DATE_AFTER_KEYWORD.exec((text ?? "").slice(0, 1500));
	if (!match) return null;
	const day = Number(match[1] ?? match[4]);
	const month = MONTHS[(match[2] ?? match[3] ?? "").toLowerCase()];
	if (!day || day > 31 || month === undefined) return null;
	let year = reference.getFullYear();
	let date = new Date(Date.UTC(year, month, day));
	// A delivery date is in the future: if it lands months in the past, it means next year.
	if (date.getTime() < reference.getTime() - 60 * 86_400_000) date = new Date(Date.UTC(++year, month, day));
	if (date.getUTCMonth() !== month) return null;
	return date.toISOString().slice(0, 10);
}
