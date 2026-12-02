-- normalize() lowercased before expanding ligatures, so a capital Œ/Æ was stored as œ/æ and "oeuf" did not find "Œufs".
UPDATE `ingredient` SET `name_norm` = replace(replace(`name_norm`, 'œ', 'oe'), 'æ', 'ae') WHERE `name_norm` LIKE '%œ%' OR `name_norm` LIKE '%æ%';
--> statement-breakpoint
UPDATE `meal` SET `name_norm` = replace(replace(`name_norm`, 'œ', 'oe'), 'æ', 'ae') WHERE `name_norm` LIKE '%œ%' OR `name_norm` LIKE '%æ%';
--> statement-breakpoint
UPDATE `ciqual_food` SET `name_norm` = replace(replace(`name_norm`, 'œ', 'oe'), 'æ', 'ae') WHERE `name_norm` LIKE '%œ%' OR `name_norm` LIKE '%æ%';
