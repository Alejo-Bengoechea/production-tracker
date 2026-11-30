ALTER TABLE `resources` ADD `languages` text DEFAULT '["es"]' NOT NULL;--> statement-breakpoint
ALTER TABLE `resources` ADD `link_basecamp` text;--> statement-breakpoint
ALTER TABLE `resources` ADD `link_kanbanize` text;--> statement-breakpoint
ALTER TABLE `resources` ADD `link_sharepoint` text;--> statement-breakpoint
UPDATE `resources` SET `languages` = json_array(`language`);