ALTER TABLE `challenges` ADD `di_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `challenges` ADD `pm_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `challenges` ADD `dg_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `challenges` ADD `qa_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `challenges` ADD `completed_at` text;