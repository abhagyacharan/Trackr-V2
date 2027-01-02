ALTER TABLE "workout" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "workout" ADD CONSTRAINT "workout_name_check" CHECK (char_length("workout"."name") between 1 and 40);