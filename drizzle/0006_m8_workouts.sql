CREATE TABLE "workout" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"date" date NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"pauses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "workout_id_user_id_unique" UNIQUE("id","user_id"),
	CONSTRAINT "workout_kind_check" CHECK ("workout"."kind" in ('weights', 'running', 'walking', 'cycling', 'swimming', 'badminton', 'other')),
	CONSTRAINT "workout_ended_at_check" CHECK ("workout"."ended_at" > "workout"."started_at" and "workout"."ended_at" - "workout"."started_at" <= interval '24 hours')
);
--> statement-breakpoint
CREATE TABLE "workout_heart" (
	"workout_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"avg_bpm" integer,
	"max_bpm" integer,
	"calories_kcal" integer,
	"series" smallint[] NOT NULL,
	"complete" boolean DEFAULT false NOT NULL,
	"synced_at" timestamp with time zone NOT NULL,
	CONSTRAINT "workout_heart_avg_bpm_check" CHECK ("workout_heart"."avg_bpm" >= 0),
	CONSTRAINT "workout_heart_max_bpm_check" CHECK ("workout_heart"."max_bpm" >= 0),
	CONSTRAINT "workout_heart_calories_kcal_check" CHECK ("workout_heart"."calories_kcal" >= 0),
	CONSTRAINT "workout_heart_series_check" CHECK (0 <= all("workout_heart"."series"))
);
--> statement-breakpoint
ALTER TABLE "workout" ADD CONSTRAINT "workout_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_heart" ADD CONSTRAINT "workout_heart_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_heart" ADD CONSTRAINT "workout_heart_workout_fk" FOREIGN KEY ("workout_id","user_id") REFERENCES "public"."workout"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workout_one_running_idx" ON "workout" USING btree ("user_id") WHERE "workout"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "workout_user_started_at_idx" ON "workout" USING btree ("user_id","started_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "workout_heart_user_id_idx" ON "workout_heart" USING btree ("user_id");