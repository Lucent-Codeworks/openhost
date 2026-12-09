ALTER TABLE "registry" ADD COLUMN "swarmServerId" text;--> statement-breakpoint
ALTER TABLE "registry" ADD COLUMN "swarmNodeId" text;--> statement-breakpoint
ALTER TABLE "registry" ADD COLUMN "appName" text;--> statement-breakpoint
ALTER TABLE "registry" ADD CONSTRAINT "registry_swarmServerId_server_serverId_fk" FOREIGN KEY ("swarmServerId") REFERENCES "public"."server"("serverId") ON DELETE cascade ON UPDATE no action;