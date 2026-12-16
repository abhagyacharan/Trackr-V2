CREATE TABLE "habit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "habit_id_user_id_unique" UNIQUE("id","user_id"),
	CONSTRAINT "habit_name_check" CHECK (char_length("habit"."name") between 1 and 30),
	CONSTRAINT "habit_position_check" CHECK ("habit"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "habit_tick" (
	"habit_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "habit_tick_pk" PRIMARY KEY("habit_id","date")
);
--> statement-breakpoint
ALTER TABLE "habit" ADD CONSTRAINT "habit_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_tick" ADD CONSTRAINT "habit_tick_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_tick" ADD CONSTRAINT "habit_tick_habit_fk" FOREIGN KEY ("habit_id","user_id") REFERENCES "public"."habit"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "habit_user_id_name_active_unique" ON "habit" USING btree ("user_id",lower("name")) WHERE "habit"."archived_at" is null;--> statement-breakpoint
CREATE INDEX "habit_tick_user_date_idx" ON "habit_tick" USING btree ("user_id","date");