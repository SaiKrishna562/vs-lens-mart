ALTER TABLE "testimonials" ADD COLUMN "rating" smallint;--> statement-breakpoint
ALTER TABLE "testimonials" ADD CONSTRAINT "testimonials_rating" CHECK ("testimonials"."rating" between 1 and 5);