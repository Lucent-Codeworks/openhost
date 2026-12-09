-- Server assignment used to apply only with an enterprise licence; without one,
-- members could use every server in the organization. Assign those servers
-- explicitly so members of unlicensed organizations keep their access.
UPDATE "member" AS m
SET "accessedServers" = s.ids
FROM (
	SELECT "organizationId", array_agg("serverId") AS ids
	FROM "server"
	GROUP BY "organizationId"
) AS s,
	"organization" AS o,
	"user" AS u
WHERE s."organizationId" = m."organization_id"
	AND o."id" = m."organization_id"
	AND u."id" = o."owner_id"
	AND m."role" NOT IN ('owner', 'admin')
	AND cardinality(m."accessedServers") = 0
	AND NOT (u."enableEnterpriseFeatures" AND u."isValidEnterpriseLicense");
