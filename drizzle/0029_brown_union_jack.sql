ALTER TABLE `finance_offers` ADD `challenge_id` text REFERENCES `resources`(`id`) ON DELETE SET NULL;
