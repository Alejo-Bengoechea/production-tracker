ALTER TABLE `account_sessions` ADD `dummy_user_id` text;--> statement-breakpoint
ALTER TABLE `users` ADD `is_dummy` integer DEFAULT false NOT NULL;
--> statement-breakpoint
INSERT INTO `user_roles` (`id`, `name`, `default_access`)
VALUES ('user-role-learning-experience-coordinator-dummy', 'Learning Experience Coordinator', 'manager')
ON CONFLICT (`name`) DO NOTHING;
--> statement-breakpoint
WITH accounts(id, first_name, access) AS (
  VALUES ('dummy-admin', 'Admin', 'admin'), ('dummy-manager', 'Manager', 'manager'),
    ('dummy-member', 'Miembro', 'member'), ('dummy-viewer', 'Viewer', 'viewer')
)
INSERT INTO `users` (`id`, `name`, `first_name`, `last_name`, `email`, `kind`, `is_dummy`, `user_role_id`, `access`)
SELECT id, first_name || ' Dummy', first_name, 'Dummy', id || '@learnops.invalid', 'account', 1,
  (SELECT `id` FROM `user_roles` WHERE `name` = 'Learning Experience Coordinator'), access
FROM accounts;
