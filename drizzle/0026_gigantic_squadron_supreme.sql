ALTER TABLE `finance_services` ADD `challenge_id` text REFERENCES `resources`(`id`) ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX `finance_services_challenge_idx` ON `finance_services` (`challenge_id`);
