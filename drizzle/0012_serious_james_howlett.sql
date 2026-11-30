ALTER TABLE `clients` ADD `state` text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE `programs` ADD `default_challenge_code` text;--> statement-breakpoint
UPDATE `programs` SET `state` = 'inactive' WHERE `state` = 'paused';--> statement-breakpoint
UPDATE `projects` SET `state` = 'inactive' WHERE `state` = 'paused';--> statement-breakpoint
UPDATE `resources`
SET `version` = CAST(MAX(1, CAST(`version` AS INTEGER)) AS TEXT)
WHERE `version` NOT GLOB '[1-9]*' OR `version` GLOB '*[^0-9]*' OR length(`version`) > 20;
