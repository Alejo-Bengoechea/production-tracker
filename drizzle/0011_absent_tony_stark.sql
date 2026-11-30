ALTER TABLE `challenges` ADD `resource_id` text REFERENCES resources(id) ON DELETE CASCADE;--> statement-breakpoint
CREATE UNIQUE INDEX `challenges_resource_id_unique` ON `challenges` (`resource_id`);
