ALTER TABLE `resources` ADD `additional_type_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
INSERT INTO `resource_types` (`id`, `name`, `code`, `icon`, `default_workflow_id`, `sort_order`)
SELECT lower(hex(randomblob(16))), 'Storyline', 'STL', 'monitor-play',
  (SELECT `id` FROM `workflows` WHERE `is_default` = 1 LIMIT 1),
  (SELECT COALESCE(MAX(`sort_order`), -1) + 1 FROM `resource_types`)
WHERE NOT EXISTS (SELECT 1 FROM `resource_types` WHERE lower(`name`) = 'storyline' OR `code` = 'STL');
