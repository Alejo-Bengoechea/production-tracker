CREATE TABLE `person_roles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `person_roles_name_unique` ON `person_roles` (`name`);--> statement-breakpoint
CREATE TABLE `user_roles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`default_access` text DEFAULT 'viewer' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_roles_name_unique` ON `user_roles` (`name`);--> statement-breakpoint
ALTER TABLE `people` ADD `person_role_id` text REFERENCES person_roles(id) ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE `users` ADD `user_role_id` text REFERENCES user_roles(id) ON DELETE RESTRICT;--> statement-breakpoint
INSERT INTO `user_roles` (`id`, `name`, `default_access`) VALUES
  ('user-role-admin', 'Admin', 'superadmin'),
  ('user-role-team-manager', 'Team Manager', 'admin'),
  ('user-role-project-manager', 'Project Manager', 'manager'),
  ('user-role-learning-experience-coordinator', 'Learning Experience Coordinator', 'manager'),
  ('user-role-graphic-designer-coordinator', 'Graphic Designer Coordinator', 'manager');--> statement-breakpoint
INSERT INTO `person_roles` (`id`, `name`, `category`) VALUES
  ('person-role-di', 'Diseñador Instruccional', 'DI'),
  ('person-role-dg', 'Diseñador Gráfico', 'DG'),
  ('person-role-qa', 'Control de calidad', 'QA'),
  ('person-role-client', 'Cliente', 'client');--> statement-breakpoint
UPDATE `people` SET `person_role_id` = (SELECT `id` FROM `person_roles` WHERE `person_roles`.`category` = `people`.`category`);--> statement-breakpoint
UPDATE `users` SET `user_role_id` = COALESCE(
  (SELECT `user_roles`.`id` FROM `roles` JOIN `user_roles` ON lower(`roles`.`name`) = lower(`user_roles`.`name`) WHERE `roles`.`id` = `users`.`role_id`),
  CASE WHEN `access` = 'superadmin' THEN 'user-role-admin' END
);--> statement-breakpoint
UPDATE `programs` SET `state` = 'archived' WHERE `state` = 'inactive';
