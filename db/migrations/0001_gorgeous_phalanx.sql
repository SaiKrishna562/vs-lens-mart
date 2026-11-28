ALTER TABLE "branch_closures" DROP CONSTRAINT "branch_closures_day";--> statement-breakpoint
ALTER TABLE "branch_closures" ADD COLUMN "repeat" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "branch_closures" ADD COLUMN "until" date;--> statement-breakpoint
ALTER TABLE "branch_closures" ADD COLUMN "kind" text DEFAULT 'closed' NOT NULL;--> statement-breakpoint
ALTER TABLE "branch_closures" ADD COLUMN "opens" time;--> statement-breakpoint
ALTER TABLE "branch_closures" ADD COLUMN "closes" time;--> statement-breakpoint
CREATE INDEX "branch_closures_day" ON "branch_closures" USING btree ("day");--> statement-breakpoint
ALTER TABLE "branch_closures" ADD CONSTRAINT "branch_closures_repeat" CHECK ("branch_closures"."repeat" in ('none', 'weekly', 'monthly_date', 'monthly_weekday', 'yearly'));--> statement-breakpoint
ALTER TABLE "branch_closures" ADD CONSTRAINT "branch_closures_kind" CHECK ("branch_closures"."kind" in ('closed', 'hours', 'open'));--> statement-breakpoint
ALTER TABLE "branch_closures" ADD CONSTRAINT "branch_closures_hours" CHECK (("branch_closures"."kind" = 'hours') = ("branch_closures"."opens" is not null and "branch_closures"."closes" is not null) and ("branch_closures"."opens" is null or "branch_closures"."closes" > "branch_closures"."opens"));--> statement-breakpoint
ALTER TABLE "branch_closures" ADD CONSTRAINT "branch_closures_until" CHECK ("branch_closures"."until" is null or ("branch_closures"."repeat" <> 'none' and "branch_closures"."until" >= "branch_closures"."day"));