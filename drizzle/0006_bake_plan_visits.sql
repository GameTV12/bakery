CREATE TABLE "bake_plan_visits" (
	"user_id" text NOT NULL,
	"plan_date" date NOT NULL,
	"visited_at" timestamp with time zone NOT NULL,
	CONSTRAINT "bake_plan_visits_user_id_plan_date_pk" PRIMARY KEY("user_id","plan_date")
);
--> statement-breakpoint
ALTER TABLE "bake_plan_visits" ADD CONSTRAINT "bake_plan_visits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;