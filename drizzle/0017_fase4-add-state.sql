DROP TABLE `resource_stages`;--> statement-breakpoint
ALTER TABLE `resources` ADD `state` text DEFAULT 'active' NOT NULL;