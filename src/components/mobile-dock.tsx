"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Contact, Inbox, SquarePen } from "lucide-react";
import { useCompose } from "@/components/compose/compose-context";
import { useSelectedMailbox } from "@/components/mailbox-provider";
import { useMessageCounts } from "@/hooks/use-message-counts";
import { useDisplayPrefs } from "@/lib/display-prefs";

const MESSAGE_FOLDERS = /^\/(inbox|starred|snoozed|sent|drafts|archived|spam|trash|folders\/[^/]+)\/[^/]+/;
const MAIL_ROOTS = /^\/(inbox|starred|snoozed|sent|drafts|archived|spam|trash|folders)(\/|$)/;

/** Floating glass tab bar for phones: the main places plus a compose button. Hidden while reading a mail. */
export function MobileDock() {
	const pathname = usePathname();
	const { prefs } = useDisplayPrefs();
	const { openComposer } = useCompose();
	const { selectedMailbox, isLoading } = useSelectedMailbox();
	const { counts } = useMessageCounts(selectedMailbox?.id, !isLoading);
	if (!prefs.mobileDock || MESSAGE_FOLDERS.test(pathname)) return null;

	const unread = counts.folders.inbox?.unread ?? 0;
	const items = [
		{ href: "/inbox", label: "Mail", Icon: Inbox, active: MAIL_ROOTS.test(pathname), badge: unread },
		{ href: "/calendar", label: "Calendar", Icon: CalendarDays, active: pathname.startsWith("/calendar"), badge: 0 },
		{ href: "/contacts", label: "Contacts", Icon: Contact, active: pathname.startsWith("/contacts"), badge: 0 },
	];

	return (
		<div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
			<nav aria-label="Main" className="pointer-events-auto flex items-center gap-1 rounded-full bg-white/60 p-1.5 shadow-[0_8px_30px_rgba(15,23,42,0.18)] ring-1 ring-white/80 backdrop-blur-xl backdrop-saturate-150">
				{items.map(({ href, label, Icon, active, badge }) => (
					<Link
						key={href}
						href={href}
						aria-label={label}
						aria-current={active ? "page" : undefined}
						className={`relative flex h-12 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-slate-900/90 text-white" : "bg-slate-900/10 text-slate-600 active:bg-slate-900/20"}`}
					>
						<Icon className="h-[22px] w-[22px]" strokeWidth={1.8} />
						{badge > 0 && (
							<span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-semibold leading-5 text-white ring-2 ring-white/70">
								{badge > 99 ? "99+" : badge}
							</span>
						)}
					</Link>
				))}
			</nav>
			<button
				type="button"
				onClick={openComposer}
				aria-label="Compose"
				className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-[0_10px_30px_rgba(37,99,235,0.45)] ring-1 ring-white/40 active:scale-95"
			>
				<SquarePen className="h-6 w-6" strokeWidth={1.8} />
			</button>
		</div>
	);
}
