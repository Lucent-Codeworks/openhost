import Alert from "@cloudscape-design/components/alert";

/**
 * Domains attached to a compose service are rendered as docker labels and only
 * take effect on the next deployment. These strings keep the "redeploy required"
 * wording consistent across the add/edit dialog, the domains list and the
 * notifications shown after create/update/delete/toggle operations.
 */
export const COMPOSE_REDEPLOY_HINT =
	"Redeploy the compose after changing its domains to apply the changes.";

export const COMPOSE_REDEPLOY_TOAST =
	"Redeploy the compose to apply the changes.";

export const ComposeRedeployAlert = (_: { className?: string }) => (
	<Alert type="info">{COMPOSE_REDEPLOY_HINT}</Alert>
);
