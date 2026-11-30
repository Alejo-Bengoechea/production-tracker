CREATE TABLE `vacations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`person_id` text,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "vacations_one_owner" CHECK(("vacations"."user_id" is null) <> ("vacations"."person_id" is null)),
	CONSTRAINT "vacations_date_order" CHECK("vacations"."start" <= "vacations"."end"),
	CONSTRAINT "vacations_valid_status" CHECK("vacations"."status" in ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX `vacations_user_idx` ON `vacations` (`user_id`);--> statement-breakpoint
CREATE INDEX `vacations_person_idx` ON `vacations` (`person_id`);