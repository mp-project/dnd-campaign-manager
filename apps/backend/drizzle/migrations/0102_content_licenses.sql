ALTER TABLE "assets" ADD COLUMN "license" jsonb;--> statement-breakpoint
ALTER TABLE "marketplace_package_versions" ADD COLUMN "license" jsonb;--> statement-breakpoint
ALTER TABLE "marketplace_package_versions" ADD COLUMN "licenses" jsonb;--> statement-breakpoint
UPDATE "rulesets" SET "license_code" = 'SRD_5_1', "attribution" = NULL, "source_reference" = '{"document":"SRD 5.1"}'::jsonb WHERE "code" = 'DND_5E_2014' AND "license_code" = 'WOTC_PHB_2014' AND "attribution" = 'Wizards of the Coast';--> statement-breakpoint
UPDATE "rulesets" SET "license_code" = 'SRD_5_2_1', "attribution" = NULL, "source_reference" = '{"document":"SRD 5.2.1"}'::jsonb WHERE "code" = 'DND_5E_2024' AND "license_code" = 'WOTC_PHB_2024' AND "attribution" = 'Wizards of the Coast';
