-- SCIM tokens are now stored as unpadded base64url SHA-256 hashes (43
-- characters) instead of plain text. Hash the plain-text tokens (24
-- characters) so existing identity provider connections keep working.
UPDATE "scim_provider"
SET "scim_token" = rtrim(
	translate(encode(sha256(convert_to("scim_token", 'UTF8')), 'base64'), '+/', '-_'),
	'='
)
WHERE length("scim_token") <> 43;
