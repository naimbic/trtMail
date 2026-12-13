import type { LucideIcon } from "lucide-react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import type { Message, MessageFolder } from "@/hooks/types";
import type { BulkMessageAction } from "@/app/api/messages/bulk/types";

export type MessageFolderConfig = {
	folder: MessageFolder;
	title: string;
	emptyText: string;
	hrefPrefix: string;
	folderId?: string;
	icon: LucideIcon;
	headerIcons?: LucideIcon[];
	badgeVariant?: "default" | "secondary" | "outline";
	showRowBadge?: boolean;
};

export type MessageListRowProps = {
	message: Message;
	config: MessageFolderConfig;
	selected: boolean;
	active?: boolean;
	compact?: boolean;
	currentAccountName?: string;
	onSelectedChange: (messageId: string, selected: boolean, groupIds?: string[]) => void;
	onMessageAction: (messageId: string, action: RowMessageAction) => Promise<void>;
	dragMessageIds: string[];
	reminder?: { status: string; dueAt: number };
	group?: MessageGroupInfo;
	/** Older message shown nested under its sender's latest message. */
	nested?: boolean;
};

export type MessageGroupInfo = {
	count: number;
	unreadCount: number;
	hasAttachments: boolean;
	expanded: boolean;
	onToggle: () => void;
	messageIds: string[];
	onAction: (action: "read" | "archive") => void;
};

export type RowMessageAction = "archive" | "trash" | "read" | "unread";

export type MessageListRowActionsProps = {
	message: Message;
	onAction: (action: RowMessageAction) => Promise<void>;
	group?: MessageGroupInfo;
	/** The row shows a photo / delivery tile on the right: keep the hover bar clear of it. */
	tile?: boolean;
};

export type MessageFolderPageProps = {
	config: MessageFolderConfig;
	compact?: boolean;
	selectedMessageId?: string;
	selection?: MessageSelectionControl;
};

export type MessageSplitLayoutProps = {
	children: ReactNode;
	config: MessageFolderConfig;
};

export type BulkMessageToolbarProps = {
	selectedCount: number;
	/** Total rows in the list; phones show "selected/total" instead of "N selected". */
	total?: number;
	/** Selected rows (sender groups when grouped), for the phone counter. */
	selectedRows?: number;
	hasUnreadSelection: boolean;
	hideSelectedCount?: boolean;
	onAction: (action: BulkMessageAction) => void;
	onMoveToFolder: (folderId: string) => void;
	onClearSelection: () => void;
	pending: boolean;
};

export type SelectedMessage = Pick<Message, "id" | "read">;

export type MessageSelectionControl = {
	selectedMessages: SelectedMessage[];
	setSelectedMessages: Dispatch<SetStateAction<SelectedMessage[]>>;
};

export type BulkMessageSelectionPaneProps = {
	selectedMessages: SelectedMessage[];
	onClearSelection: () => void;
};

export type PageRange = {
	start: number;
	end: number;
	total: number;
};

export type EmailPageTitleInput = {
	location: string;
	total: number;
	unread: number;
	emailAddress: string | null;
};
