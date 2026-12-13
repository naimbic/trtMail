ALTER TABLE `messages` ADD `category` text;
--> statement-breakpoint
CREATE INDEX `messages_category_idx` ON `messages` (`mailbox_id`, `category`);
