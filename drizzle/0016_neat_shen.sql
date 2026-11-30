CREATE TABLE `people` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`color` text DEFAULT '#64748b' NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`resource_id` text,
	`name` text NOT NULL,
	`program` text DEFAULT 'AMZL' NOT NULL,
	`project` text,
	`in_tracker` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'todo' NOT NULL,
	`di_id` text,
	`pm_id` text,
	`dg_id` text,
	`qa_id` text,
	`start_date` text,
	`completed_at` text,
	`overrides` text DEFAULT '{}' NOT NULL,
	`release_week` integer,
	`distributed` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`resource_id`) REFERENCES `resources`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`di_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`pm_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`dg_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`qa_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_challenges`("id", "resource_id", "name", "program", "project", "in_tracker", "status", "di_id", "pm_id", "dg_id", "qa_id", "start_date", "completed_at", "overrides", "release_week", "distributed", "sort_order", "created_at", "updated_at") SELECT "id", "resource_id", "name", "program", "project", "in_tracker", "status", "di_id", "pm_id", "dg_id", "qa_id", "start_date", "completed_at", "overrides", "release_week", "distributed", "sort_order", "created_at", "updated_at" FROM `challenges`;--> statement-breakpoint
DROP TABLE `challenges`;--> statement-breakpoint
ALTER TABLE `__new_challenges` RENAME TO `challenges`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `challenges_resource_id_unique` ON `challenges` (`resource_id`);--> statement-breakpoint
CREATE TABLE `__new_resource_types` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`code` text NOT NULL,
	`icon` text DEFAULT 'file' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_resource_types`("id", "name", "code", "icon", "sort_order", "created_at") SELECT "id", "name", "code", "icon", "sort_order", "created_at" FROM `resource_types`;--> statement-breakpoint
DROP TABLE `resource_types`;--> statement-breakpoint
ALTER TABLE `__new_resource_types` RENAME TO `resource_types`;--> statement-breakpoint
CREATE UNIQUE INDEX `resource_types_code_unique` ON `resource_types` (`code`);--> statement-breakpoint
ALTER TABLE `users` DROP COLUMN `job_title`;