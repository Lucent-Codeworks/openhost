-- SSO now requires each provider's email domains to be verified before it can
-- be used. Providers created before that keep working.
UPDATE "sso_provider" SET "domain_verified" = true WHERE "domain_verified" = false;
