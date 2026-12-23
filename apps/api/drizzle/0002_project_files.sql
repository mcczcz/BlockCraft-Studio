CREATE TABLE "project_files" (
	"project_id" uuid NOT NULL,
	"path" text NOT NULL,
	"kind" text NOT NULL,
	"content" text,
	"asset_key" text,
	CONSTRAINT "project_files_pk" PRIMARY KEY("project_id","path")
);
--> statement-breakpoint
LOCK TABLE "projects" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
INSERT INTO "project_files" ("project_id", "path", "kind", "content", "asset_key")
SELECT
	projects."id",
	files."path",
	files."value"->>'kind',
	CASE WHEN files."value"->>'kind' = 'text' THEN files."value"->>'content' END,
	CASE WHEN files."value"->>'kind' = 'binary' THEN files."value"->>'key' END
FROM "projects"
CROSS JOIN LATERAL jsonb_each("projects"."vfs_snapshot"->'files') AS files("path", "value");
--> statement-breakpoint
ALTER TABLE "project_files" ADD CONSTRAINT "project_files_project_id_projects_id_fk"
FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "projects" DROP COLUMN "vfs_snapshot", ALTER COLUMN "storage_bytes" TYPE bigint;
