CREATE TABLE `user_photos` (
	`user_id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `users` ADD `first_name` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `last_name` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `job_title` text;--> statement-breakpoint
ALTER TABLE `users` ADD `photo_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `users` SET `first_name` = CASE WHEN instr(`name`, ' ') > 0 THEN substr(`name`, 1, instr(`name`, ' ') - 1) ELSE `name` END, `last_name` = CASE WHEN instr(`name`, ' ') > 0 THEN substr(`name`, instr(`name`, ' ') + 1) ELSE '' END;
--> statement-breakpoint
UPDATE `users` SET `job_title` = CASE
  WHEN `access` = 'admin' THEN 'Team Manager'
  WHEN `access` = 'viewer' THEN 'Project Manager'
  WHEN `role_id` IN (SELECT `id` FROM `roles` WHERE `key` = 'DI') THEN 'Learning Experience Coordinator'
  WHEN `role_id` IN (SELECT `id` FROM `roles` WHERE `key` = 'DG') THEN 'Graphic Designer'
  ELSE NULL END;
