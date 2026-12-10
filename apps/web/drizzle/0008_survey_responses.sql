CREATE TABLE "survey_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"survey_key" text NOT NULL,
	"user_id" text,
	"status" text NOT NULL,
	"skipped_at_step" text,
	"interested" boolean,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"comment" text,
	"platform" text,
	"app_version" text,
	"duration_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "survey_responses" ADD CONSTRAINT "survey_responses_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "survey_responses_key_user_idx" ON "survey_responses" USING btree ("survey_key","user_id");--> statement-breakpoint
CREATE INDEX "survey_responses_key_created_idx" ON "survey_responses" USING btree ("survey_key","created_at" DESC NULLS LAST);