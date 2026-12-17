CREATE TABLE "health_day" (
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"sleep_min" integer,
	"in_bed_min" integer,
	"deep_min" integer,
	"light_min" integer,
	"rem_min" integer,
	"awake_min" integer,
	"sleep_start" timestamp with time zone,
	"sleep_end" timestamp with time zone,
	"resting_hr" integer,
	"hrv_ms" integer,
	"synced_at" timestamp with time zone NOT NULL,
	CONSTRAINT "health_day_pk" PRIMARY KEY("user_id","date"),
	CONSTRAINT "health_day_sleep_min_check" CHECK ("health_day"."sleep_min" >= 0),
	CONSTRAINT "health_day_in_bed_min_check" CHECK ("health_day"."in_bed_min" >= 0),
	CONSTRAINT "health_day_deep_min_check" CHECK ("health_day"."deep_min" >= 0),
	CONSTRAINT "health_day_light_min_check" CHECK ("health_day"."light_min" >= 0),
	CONSTRAINT "health_day_rem_min_check" CHECK ("health_day"."rem_min" >= 0),
	CONSTRAINT "health_day_awake_min_check" CHECK ("health_day"."awake_min" >= 0),
	CONSTRAINT "health_day_resting_hr_check" CHECK ("health_day"."resting_hr" >= 0),
	CONSTRAINT "health_day_hrv_ms_check" CHECK ("health_day"."hrv_ms" >= 0)
);
--> statement-breakpoint
ALTER TABLE "health_day" ADD CONSTRAINT "health_day_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;