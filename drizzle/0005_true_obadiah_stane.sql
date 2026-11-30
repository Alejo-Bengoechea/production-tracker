ALTER TABLE `challenges` ADD `project` text;--> statement-breakpoint
ALTER TABLE `challenges` ADD `in_tracker` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `challenges` SET `in_tracker` = true;
