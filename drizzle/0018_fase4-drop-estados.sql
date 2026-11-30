DROP TABLE `statuses`;--> statement-breakpoint
DROP TABLE `workflow_stages`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_resources` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`seq` integer NOT NULL,
	`external_code` text,
	`title` text NOT NULL,
	`description` text,
	`type_id` text NOT NULL,
	`additional_type_ids` text DEFAULT '[]' NOT NULL,
	`program_id` text NOT NULL,
	`project_id` text,
	`journey_order` integer,
	`workflow_id` text NOT NULL,
	`state` text DEFAULT 'active' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`languages` text DEFAULT '["es"]' NOT NULL,
	`duration_minutes` integer,
	`estimated_hours` real DEFAULT 0 NOT NULL,
	`version` text DEFAULT '1.0' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`link_basecamp` text,
	`link_kanbanize` text,
	`link_sharepoint` text,
	`requested_at` text,
	`start_date` text,
	`due_date` text,
	`delivered_at` text,
	`created_by_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`type_id`) REFERENCES `resource_types`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`program_id`) REFERENCES `programs`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`workflow_id`) REFERENCES `workflows`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_resources`("id", "code", "seq", "external_code", "title", "description", "type_id", "additional_type_ids", "program_id", "project_id", "journey_order", "workflow_id", "state", "priority", "languages", "duration_minutes", "estimated_hours", "version", "tags", "link_basecamp", "link_kanbanize", "link_sharepoint", "requested_at", "start_date", "due_date", "delivered_at", "created_by_id", "created_at", "updated_at") SELECT "id", "code", "seq", "external_code", "title", "description", "type_id", "additional_type_ids", "program_id", "project_id", "journey_order", "workflow_id", "state", "priority", "languages", "duration_minutes", "estimated_hours", "version", "tags", "link_basecamp", "link_kanbanize", "link_sharepoint", "requested_at", "start_date", "due_date", "delivered_at", "created_by_id", "created_at", "updated_at" FROM `resources`;--> statement-breakpoint
DROP TABLE `resources`;--> statement-breakpoint
ALTER TABLE `__new_resources` RENAME TO `resources`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `resources_code_unique` ON `resources` (`code`);--> statement-breakpoint
CREATE INDEX `resources_program_idx` ON `resources` (`program_id`);--> statement-breakpoint
CREATE INDEX `resources_project_idx` ON `resources` (`project_id`);--> statement-breakpoint
CREATE INDEX `resources_state_idx` ON `resources` (`state`);--> statement-breakpoint
CREATE INDEX `resources_due_idx` ON `resources` (`due_date`);--> statement-breakpoint
ALTER TABLE `workflows` DROP COLUMN `description`;