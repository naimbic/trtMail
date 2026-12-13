"use client";

import { useState } from "react";
import { Archive, Clock, Mail, MailCheck, MailOpen, Pin, Reply, ReplyAll, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import { useCompose } from "@/components/compose/compose-context";
import { buildReplyAllCc, createReplyDraft } from "@/components/message-actions/utils";
import type { MessageListRowActionsProps } from "./types";
import { getSnoozePresets, isMessageSnoozed, snoozeMessage, toggleMessagePin, toggleMessageStar, unsnoozeMessage } from "./message-list-row-actions-utils";

export function MessageListRowActions({ message, onAction, group, tile = false }: MessageListRowActionsProps) {
	const { openDraftComposer } = useCompose();
	const [snoozeOpen, setSnoozeOpen] = useState(false);
	const [snoozedUntil, setSnoozedUntil] = useState(() => getSnoozePresets()[0].value);
	const [snoozing, setSnoozing] = useState(false);
	const [replying, setReplying] = useState(false);
	const [pinned, setPinned] = useState(Boolean(message.pinned));
	const [starred, setStarred] = useState(Boolean(message.starred));
	const [error, setError] = useState<string | null>(null);
	const snoozePresets = getSnoozePresets();
	const snoozed = isMessageSnoozed(message.snoozedUntil);
	const readAction = message.read ? "unread" : "read";
	// Rows with actions are inbound inbox/snoozed messages: reply goes to the sender,
	// and we are the recipient (toAddr).
	const replyAllCc = buildReplyAllCc({
		toAddr: message.toAddr,
		ccAddr: message.ccAddr,
		ownAddress: message.toAddr,
		senderAddress: message.fromAddr,
	});

	async function handleReply(cc?: string) {
		setReplying(true);
		setError(null);
		try {
			const draftId = await createReplyDraft({
				mailboxId: message.mailboxId,
				senderAddress: message.fromAddr,
				ownAddress: message.toAddr,
				subject: message.subject,
				bodyText: message.textBody ?? message.snippet,
				cc,
			});
			openDraftComposer(draftId, message.id);
		} catch (replyError) {
			setError(replyError instanceof Error ? replyError.message : "Could not start reply");
		} finally {
			setReplying(false);
		}
	}
	// Color the snooze clock by status: blue = snoozed/upcoming, red = past its snooze time.
	const snoozeAt = message.snoozedUntil ? new Date(message.snoozedUntil).getTime() : null;
	const snoozeColor = snoozeAt ? (snoozeAt < Date.now() ? "text-red-500" : "text-blue-500") : "";

	async function handleSnooze() {
		setSnoozing(true);
		setError(null);
		try {
			await snoozeMessage(message.id, snoozedUntil);
			setSnoozeOpen(false);
		} catch (nextError) {
			setError(nextError instanceof Error ? nextError.message : "Unable to snooze message");
		} finally {
			setSnoozing(false);
		}
	}

	return (
		<>
			<div className={`pointer-events-none absolute bottom-1.5 z-10 flex items-center max-md:hidden gap-px rounded-full border border-neutral-200 bg-white px-0.5 opacity-0 shadow-sm [&_button]:h-6 [&_button]:w-6 [&_button]:min-w-0 [&_button]:p-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 ${tile ? "right-[6.5rem]" : "right-4"}`}>
				<Tooltip label={message.replied ? "Replied — reply again" : "Reply"}>
					<Button type="button" variant="ghost" size="sm" disabled={replying} onClick={() => void handleReply()} aria-label="Reply">
						<Reply className={`h-3.5 w-3.5 ${message.replied ? "text-blue-600" : ""}`} />
					</Button>
				</Tooltip>
				{replyAllCc && (
					<Tooltip label="Reply all">
						<Button type="button" variant="ghost" size="sm" disabled={replying} onClick={() => void handleReply(replyAllCc)} aria-label="Reply all">
							<ReplyAll className={`h-3.5 w-3.5 ${message.replied ? "text-blue-600" : ""}`} />
						</Button>
					</Tooltip>
				)}
				<span className="mx-0.5 h-4 w-px bg-neutral-200" />
				<Tooltip label={pinned ? "Unpin" : "Pin"}>
					<Button type="button" variant="ghost" size="sm" onClick={() => void toggleMessagePin(message.id).then((r) => setPinned(r.pinned))} aria-label={pinned ? "Unpin" : "Pin"}>
						<Pin className={`h-3.5 w-3.5 ${pinned ? "fill-blue-500 text-blue-500" : ""}`} />
					</Button>
				</Tooltip>
				<Tooltip label={starred ? "Unstar" : "Star"}>
					<Button type="button" variant="ghost" size="sm" onClick={() => void toggleMessageStar(message.id).then((r) => setStarred(r.starred))} aria-label={starred ? "Unstar" : "Star"}>
						<Star className={`h-3.5 w-3.5 ${starred ? "fill-amber-400 text-amber-400" : ""}`} />
					</Button>
				</Tooltip>
				<Tooltip label="Archive">
					<Button type="button" variant="ghost" size="sm" onClick={() => void onAction("archive")} aria-label="Archive">
						<Archive className="h-3.5 w-3.5" />
					</Button>
				</Tooltip>
				<Tooltip label="Trash">
					<Button type="button" variant="ghost" size="sm" onClick={() => void onAction("trash")} aria-label="Trash">
						<Trash2 className="h-3.5 w-3.5" />
					</Button>
				</Tooltip>
				<Tooltip label={readAction === "read" ? "Mark as read" : "Mark as unread"}>
					<Button type="button" variant="ghost" size="sm" onClick={() => void onAction(readAction)} aria-label={readAction === "read" ? "Mark as read" : "Mark as unread"}>
						{readAction === "read" ? <MailOpen className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />}
					</Button>
				</Tooltip>
				<Tooltip label={snoozed ? "Unsnooze" : "Snooze"}>
					<Button type="button" variant="ghost" size="sm" onClick={() => {
						if (snoozed) {
							void unsnoozeMessage(message.id);
							return;
						}
						setSnoozeOpen(true);
					}} aria-label={snoozed ? "Unsnooze" : "Snooze"}>
						<Clock className={`h-3.5 w-3.5 ${snoozeColor}`} />
					</Button>
				</Tooltip>
				{group && group.count > 1 && (
					<>
						<span className="mx-0.5 h-4 w-px bg-neutral-200" />
						<Tooltip label={`Mark all ${group.count} from this sender as read`}>
							<Button type="button" variant="ghost" size="sm" onClick={() => group.onAction("read")} aria-label={`Mark all ${group.count} as read`}>
								<MailCheck className="h-3.5 w-3.5 text-blue-600" />
							</Button>
						</Tooltip>
						<Tooltip label={`Archive all ${group.count} from this sender`}>
							<Button type="button" variant="ghost" size="sm" onClick={() => group.onAction("archive")} aria-label={`Archive all ${group.count}`}>
								<Archive className="h-3.5 w-3.5 text-blue-600" />
							</Button>
						</Tooltip>
					</>
				)}
			</div>

			<Dialog open={snoozeOpen} onOpenChange={setSnoozeOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Snooze email</DialogTitle>
						<DialogDescription>Hide this email from the inbox until the time you choose.</DialogDescription>
					</DialogHeader>
					<div className="space-y-4">
						<div className="grid grid-cols-2 gap-2">
							{snoozePresets.map((preset) => (
								<Button key={preset.label} type="button" variant={snoozedUntil === preset.value ? "default" : "outline"} size="sm" onClick={() => setSnoozedUntil(preset.value)}>
									{preset.label}
								</Button>
							))}
						</div>
						<div className="space-y-2">
							<label htmlFor={`snooze-until-${message.id}`} className="text-sm font-medium text-neutral-700">Select date and time</label>
							<Input id={`snooze-until-${message.id}`} type="datetime-local" value={snoozedUntil} onChange={(event) => setSnoozedUntil(event.target.value)} />
						</div>
						{error && <p className="text-sm text-red-600">{error}</p>}
						<Button type="button" onClick={() => void handleSnooze()} disabled={snoozing}>
							{snoozing ? "Snoozing..." : "Snooze"}
						</Button>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
