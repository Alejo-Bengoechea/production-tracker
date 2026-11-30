ALTER TABLE `challenges` ADD `di_user_id` text REFERENCES `users`(`id`) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `challenges` ADD `dg_user_id` text REFERENCES `users`(`id`) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `challenges` ADD `qa_user_id` text REFERENCES `users`(`id`) ON DELETE SET NULL;
--> statement-breakpoint
INSERT INTO `challenges` (`id`, `resource_id`, `name`, `program`, `status`)
SELECT r.`id`, r.`id`, r.`title`,
  CASE WHEN upper(p.`code`) IN ('AMZL', 'EUCF', 'LEAN') THEN upper(p.`code`) ELSE 'AMZL' END,
  'done'
FROM `resources` r JOIN `programs` p ON p.`id` = r.`program_id`
WHERE NOT EXISTS (SELECT 1 FROM `challenges` c WHERE c.`resource_id` = r.`id`);
--> statement-breakpoint
WITH technical_assignments AS (
  SELECT a.`resource_id`, role.`key`, a.`user_id`
  FROM `resource_assignments` a
  JOIN `roles` role ON role.`id` = a.`role_id`
  JOIN `users` u ON u.`id` = a.`user_id` AND u.`kind` = 'account'
)
UPDATE `challenges` AS c SET
  `status` = 'done',
  `completed_at` = coalesce(c.`completed_at`, (SELECT `delivered_at` FROM `resources` WHERE `id` = c.`resource_id`)),
  `di_user_id` = CASE WHEN c.`di_id` IS NULL THEN (SELECT `user_id` FROM technical_assignments WHERE `resource_id` = c.`resource_id` AND `key` = 'DI') END,
  `dg_user_id` = CASE WHEN c.`dg_id` IS NULL THEN (SELECT `user_id` FROM technical_assignments WHERE `resource_id` = c.`resource_id` AND `key` = 'DG') END,
  `qa_user_id` = CASE WHEN c.`qa_id` IS NULL THEN (SELECT `user_id` FROM technical_assignments WHERE `resource_id` = c.`resource_id` AND `key` = 'QA') END;
