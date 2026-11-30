CREATE TABLE `finance_offers` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`product` text NOT NULL,
	`price_cents` integer NOT NULL,
	`workspace_id` text,
	`status` text DEFAULT 'Pendiente de enviar' NOT NULL,
	`comments` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `finance_offers_identifier_unique` ON `finance_offers` (`identifier`);--> statement-breakpoint
CREATE TABLE `finance_services` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`service` text NOT NULL,
	`collaborator_id` text,
	`workspace` text DEFAULT 'Pendiente' NOT NULL,
	`product` text NOT NULL,
	`assigned` text,
	`charged` text,
	`size` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`collaborator_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `finance_services_client_idx` ON `finance_services` (`client_id`);
