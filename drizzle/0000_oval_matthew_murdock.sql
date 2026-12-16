CREATE TYPE "public"."status" AS ENUM('ativa', 'pausada', 'resetada');--> statement-breakpoint
CREATE TABLE "conta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userName" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"senha" varchar(255) NOT NULL,
	CONSTRAINT "conta_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "inimigo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"codigo" varchar(50) NOT NULL,
	"nome" varchar(255),
	"img_idle" varchar(255),
	"img_act" varchar(255),
	"personalizado" boolean DEFAULT false NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"hp" integer DEFAULT 50 NOT NULL,
	"hpMax" integer DEFAULT 50 NOT NULL,
	CONSTRAINT "inimigo_hp_check" CHECK ("inimigo"."hp" >= 0 AND "inimigo"."hp" <= "inimigo"."hpMax"),
	CONSTRAINT "inimigo_max_check" CHECK ("inimigo"."hpMax" > 0)
);
--> statement-breakpoint
CREATE TABLE "personagem" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"codigo" varchar(50) DEFAULT 'guerreiro' NOT NULL,
	"nome" varchar(255),
	"img_idle" varchar(255),
	"img_act" varchar(255),
	"img_down" varchar(255),
	"personalizado" boolean DEFAULT false NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"hp" integer DEFAULT 100 NOT NULL,
	"hpMax" integer DEFAULT 100 NOT NULL,
	"mp" integer DEFAULT 100 NOT NULL,
	"mpMax" integer DEFAULT 100 NOT NULL,
	CONSTRAINT "personagem_hp_check" CHECK ("personagem"."hp" >= 0 AND "personagem"."hp" <= "personagem"."hpMax"),
	CONSTRAINT "personagem_mp_check" CHECK ("personagem"."mp" >= 0 AND "personagem"."mp" <= "personagem"."mpMax"),
	CONSTRAINT "personagem_max_check" CHECK ("personagem"."hpMax" > 0 AND "personagem"."mpMax" >= 0)
);
--> statement-breakpoint
CREATE TABLE "run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"status" "status" NOT NULL,
	"iniciadaEM" date NOT NULL,
	"turnoAtual" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skill" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" varchar(50) NOT NULL,
	"nome" varchar(255),
	"img" varchar(255),
	"personalizado" boolean DEFAULT false NOT NULL,
	"dmg" integer,
	"cost" integer,
	"descricao" varchar(255),
	"personagem_id" uuid,
	"inimigo_id" uuid,
	"ordem" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "skill_personagem_codigo_uq" UNIQUE("personagem_id","codigo"),
	CONSTRAINT "skill_inimigo_codigo_uq" UNIQUE("inimigo_id","codigo"),
	CONSTRAINT "skill_dono_check" CHECK (num_nonnulls("skill"."personagem_id", "skill"."inimigo_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "inimigo" ADD CONSTRAINT "inimigo_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personagem" ADD CONSTRAINT "personagem_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill" ADD CONSTRAINT "skill_personagem_id_personagem_id_fk" FOREIGN KEY ("personagem_id") REFERENCES "public"."personagem"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill" ADD CONSTRAINT "skill_inimigo_id_inimigo_id_fk" FOREIGN KEY ("inimigo_id") REFERENCES "public"."inimigo"("id") ON DELETE no action ON UPDATE no action;