ALTER TABLE "projects" ADD COLUMN "history_bytes" bigint;--> statement-breakpoint
CREATE INDEX "project_commit_changes_asset_idx" ON "project_commit_changes" USING btree ("asset_key") WHERE "project_commit_changes"."asset_key" is not null;--> statement-breakpoint
CREATE INDEX "project_files_asset_idx" ON "project_files" USING btree ("asset_key") WHERE "project_files"."asset_key" is not null;