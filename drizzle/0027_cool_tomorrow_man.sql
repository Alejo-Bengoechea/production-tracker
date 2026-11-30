CREATE TABLE `workspace_projects` (
	`code` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE `finance_offers` ADD `currency` text DEFAULT 'EUR' NOT NULL;
--> statement-breakpoint
INSERT INTO `workspace_projects` (`code`) VALUES ('250009'), ('250010'), ('250031'), ('260024'), ('260046');
