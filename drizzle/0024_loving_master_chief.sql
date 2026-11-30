PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_finance_services` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`service` text NOT NULL,
	`collaborator_id` text,
	`workspace` text DEFAULT 'Pendiente' NOT NULL,
	`product` text NOT NULL,
	`assigned` text,
	`charged` text,
	`size` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`service`) REFERENCES `person_roles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`collaborator_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `person_roles` (`id`, `name`)
SELECT 'legacy-service-' || lower(hex(s.`service`)), s.`service`
FROM (SELECT DISTINCT `service` FROM `finance_services`) s
WHERE NOT EXISTS (SELECT 1 FROM `person_roles` r WHERE r.`name` = s.`service` OR r.`id` = s.`service`);--> statement-breakpoint
INSERT INTO `__new_finance_services`("id", "client_id", "service", "collaborator_id", "workspace", "product", "assigned", "charged", "size", "created_at")
SELECT f."id", f."client_id", COALESCE(
  (SELECT r."id" FROM "person_roles" r WHERE r."id" = f."service"),
  (SELECT r."id" FROM "person_roles" r WHERE r."name" = f."service")
), f."collaborator_id", f."workspace", f."product", f."assigned", f."charged", f."size", f."created_at"
FROM "finance_services" f;--> statement-breakpoint
DROP TABLE `finance_services`;--> statement-breakpoint
ALTER TABLE `__new_finance_services` RENAME TO `finance_services`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `finance_services_client_idx` ON `finance_services` (`client_id`);
