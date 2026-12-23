ALTER TABLE "projects" ADD COLUMN "current_commit_id" uuid;
CREATE TABLE "project_commits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
  "parent_id" uuid,
  "message" text NOT NULL,
  "project_name" text NOT NULL,
  "namespace" text NOT NULL,
  "selected_path" text,
  "full_snapshot" boolean DEFAULT true NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX "project_commits_project_created_idx" ON "project_commits" USING btree ("project_id", "created_at");
CREATE TABLE "project_commit_changes" (
  "commit_id" uuid NOT NULL REFERENCES "project_commits"("id") ON DELETE cascade,
  "path" text NOT NULL,
  "kind" text,
  "content" text,
  "asset_key" text,
  "deleted" boolean DEFAULT false NOT NULL,
  CONSTRAINT "project_commit_changes_pk" PRIMARY KEY("commit_id", "path")
);
ALTER TABLE "projects" ADD CONSTRAINT "projects_current_commit_fk" FOREIGN KEY ("current_commit_id") REFERENCES "project_commits"("id") ON DELETE SET NULL;
