-- Solace database schema (PostgreSQL)
-- Paste this whole file into Neon's SQL Editor and click Run, ONCE, on an empty database.
-- Generated from src/db/schema.ts with: npx drizzle-kit export --dialect=postgresql --schema=./src/db/schema.ts

CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"mode" text DEFAULT 'listen' NOT NULL,
	"crisis_flagged" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "exercise_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"exercise_slug" text NOT NULL,
	"exercise_title" text NOT NULL,
	"category" text NOT NULL,
	"duration_seconds" integer NOT NULL,
	"mood_before" integer,
	"mood_after" integer,
	"reflection_note" text DEFAULT '' NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "journal_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"prompt_type" text DEFAULT 'free' NOT NULL,
	"content" text NOT NULL,
	"mood_tag" text DEFAULT 'Steady' NOT NULL,
	"sentiment_score" real,
	"cognitive_distortions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ai_reframe" jsonb,
	"crisis_flagged" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"detected_emotion" text,
	"sentiment_score" real,
	"cognitive_distortions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"risk_level" text DEFAULT 'low' NOT NULL,
	"crisis_flagged" boolean DEFAULT false NOT NULL,
	"suggested_exercise" text,
	"engine" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "mood_check_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"mood_score" integer NOT NULL,
	"mood_label" text NOT NULL,
	"energy_level" integer DEFAULT 3 NOT NULL,
	"sleep_hours" real,
	"emotions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"ai_reflection" text DEFAULT '' NOT NULL,
	"suggested_exercise" text,
	"crisis_flagged" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "safety_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"warning_signs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"coping_steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"reasons_to_stay" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"safe_environment" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"trusted_contacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"professional_contact" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "safety_plans_user_id_unique" UNIQUE("user_id")
);

CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);

CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"preferred_mode" text DEFAULT 'listen' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);

CREATE TABLE "wellness_screenings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"phq1" integer NOT NULL,
	"phq2" integer NOT NULL,
	"gad1" integer NOT NULL,
	"gad2" integer NOT NULL,
	"phq_total" integer NOT NULL,
	"gad_total" integer NOT NULL,
	"summary_note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "exercise_sessions" ADD CONSTRAINT "exercise_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "mood_check_ins" ADD CONSTRAINT "mood_check_ins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "safety_plans" ADD CONSTRAINT "safety_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "wellness_screenings" ADD CONSTRAINT "wellness_screenings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "conversations_user_updated_idx" ON "conversations" USING btree ("user_id","updated_at");
CREATE INDEX "exercise_sessions_user_completed_idx" ON "exercise_sessions" USING btree ("user_id","completed_at");
CREATE INDEX "journal_entries_user_created_idx" ON "journal_entries" USING btree ("user_id","created_at");
CREATE INDEX "messages_conv_created_idx" ON "messages" USING btree ("conversation_id","created_at");
CREATE INDEX "mood_check_ins_user_created_idx" ON "mood_check_ins" USING btree ("user_id","created_at");
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");
CREATE INDEX "wellness_screenings_user_created_idx" ON "wellness_screenings" USING btree ("user_id","created_at");
