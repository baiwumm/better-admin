CREATE INDEX "users_dept_id_idx" ON "users" USING btree ("dept_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens" USING btree ("expires_at");