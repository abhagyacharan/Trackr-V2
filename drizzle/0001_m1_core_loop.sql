CREATE TABLE "exercise" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"kind" text NOT NULL,
	"per_dumbbell" boolean DEFAULT false NOT NULL,
	"muscle" text,
	"catalog_key" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exercise_id_user_id_unique" UNIQUE("id","user_id"),
	CONSTRAINT "exercise_user_id_name_key_unique" UNIQUE("user_id","name_key"),
	CONSTRAINT "exercise_name_check" CHECK (char_length("exercise"."name") between 1 and 60),
	CONSTRAINT "exercise_name_key_check" CHECK (char_length("exercise"."name_key") between 1 and 60),
	CONSTRAINT "exercise_kind_check" CHECK ("exercise"."kind" in ('weights', 'bodyweight')),
	CONSTRAINT "exercise_muscle_check" CHECK ("exercise"."muscle" in ('chest', 'back', 'shoulders', 'arms', 'legs', 'core'))
);
--> statement-breakpoint
CREATE TABLE "lift_set" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"exercise_id" uuid NOT NULL,
	"date" date NOT NULL,
	"weight_g" integer NOT NULL,
	"reps" smallint NOT NULL,
	"e1rm_g" integer,
	"pr_kind" text,
	"first_log" boolean DEFAULT false NOT NULL,
	"logged_at" timestamp with time zone NOT NULL,
	CONSTRAINT "lift_set_reps_check" CHECK ("lift_set"."reps" between 1 and 100),
	CONSTRAINT "lift_set_weight_g_check" CHECK ("lift_set"."weight_g" between 0 and 1000000),
	CONSTRAINT "lift_set_e1rm_g_check" CHECK ("lift_set"."e1rm_g" >= 0),
	CONSTRAINT "lift_set_pr_kind_check" CHECK ("lift_set"."pr_kind" in ('reps', 'e1rm', 'both'))
);
--> statement-breakpoint
CREATE TABLE "split_day" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"position" smallint NOT NULL,
	"name" text NOT NULL,
	"is_rest" boolean DEFAULT false NOT NULL,
	CONSTRAINT "split_day_id_user_id_unique" UNIQUE("id","user_id"),
	CONSTRAINT "split_day_name_check" CHECK (char_length("split_day"."name") between 1 and 30),
	CONSTRAINT "split_day_position_check" CHECK ("split_day"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "split_day_exercise" (
	"split_day_id" uuid NOT NULL,
	"exercise_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "split_day_exercise_pk" PRIMARY KEY("split_day_id","exercise_id"),
	CONSTRAINT "split_day_exercise_position_check" CHECK ("split_day_exercise"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "workout_day" (
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"split_day_id" uuid,
	CONSTRAINT "workout_day_pk" PRIMARY KEY("user_id","date")
);
--> statement-breakpoint
ALTER TABLE "exercise" ADD CONSTRAINT "exercise_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lift_set" ADD CONSTRAINT "lift_set_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lift_set" ADD CONSTRAINT "lift_set_exercise_fk" FOREIGN KEY ("exercise_id","user_id") REFERENCES "public"."exercise"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_day" ADD CONSTRAINT "split_day_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_day_exercise" ADD CONSTRAINT "split_day_exercise_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_day_exercise" ADD CONSTRAINT "split_day_exercise_day_fk" FOREIGN KEY ("split_day_id","user_id") REFERENCES "public"."split_day"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_day_exercise" ADD CONSTRAINT "split_day_exercise_exercise_fk" FOREIGN KEY ("exercise_id","user_id") REFERENCES "public"."exercise"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_day" ADD CONSTRAINT "workout_day_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_day" ADD CONSTRAINT "workout_day_split_day_fk" FOREIGN KEY ("split_day_id","user_id") REFERENCES "public"."split_day"("id","user_id") ON DELETE SET NULL ("split_day_id") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lift_set_user_exercise_date_idx" ON "lift_set" USING btree ("user_id","exercise_id","date");--> statement-breakpoint
CREATE INDEX "lift_set_user_date_idx" ON "lift_set" USING btree ("user_id","date");