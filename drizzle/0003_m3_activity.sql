CREATE TABLE "activity_day" (
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"steps" integer,
	"active_minutes" integer,
	"calories_kcal" integer,
	"distance_m" integer,
	"synced_at" timestamp with time zone NOT NULL,
	CONSTRAINT "activity_day_pk" PRIMARY KEY("user_id","date"),
	CONSTRAINT "activity_day_steps_check" CHECK ("activity_day"."steps" >= 0),
	CONSTRAINT "activity_day_active_minutes_check" CHECK ("activity_day"."active_minutes" >= 0),
	CONSTRAINT "activity_day_calories_kcal_check" CHECK ("activity_day"."calories_kcal" >= 0),
	CONSTRAINT "activity_day_distance_m_check" CHECK ("activity_day"."distance_m" >= 0)
);
--> statement-breakpoint
CREATE TABLE "google_connection" (
	"user_id" text PRIMARY KEY NOT NULL,
	"health_user_id" text NOT NULL,
	"google_sub" text,
	"google_email" text,
	"scopes" text NOT NULL,
	"refresh_token_enc" "bytea" NOT NULL,
	"access_token_enc" "bytea" NOT NULL,
	"access_expires_at" timestamp with time zone NOT NULL,
	"refresh_expires_at" timestamp with time zone,
	"status" text DEFAULT 'active' NOT NULL,
	"last_synced_at" timestamp with time zone,
	"next_sync_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_until" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_connection_status_check" CHECK ("google_connection"."status" in ('active', 'expired', 'error'))
);
--> statement-breakpoint
ALTER TABLE "activity_day" ADD CONSTRAINT "activity_day_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_connection" ADD CONSTRAINT "google_connection_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "google_connection_status_next_sync_idx" ON "google_connection" USING btree ("status","next_sync_at");