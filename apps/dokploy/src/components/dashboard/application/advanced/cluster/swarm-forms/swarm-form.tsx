import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

export type SwarmServiceType =
	| "postgres"
	| "mariadb"
	| "mongo"
	| "mysql"
	| "redis"
	| "application"
	| "libsql";

export const useSwarmService = (id: string, type: SwarmServiceType) => {
	const queryMap = {
		postgres: () =>
			api.postgres.one.useQuery({ postgresId: id }, { enabled: !!id }),
		redis: () => api.redis.one.useQuery({ redisId: id }, { enabled: !!id }),
		mysql: () => api.mysql.one.useQuery({ mysqlId: id }, { enabled: !!id }),
		mariadb: () =>
			api.mariadb.one.useQuery({ mariadbId: id }, { enabled: !!id }),
		application: () =>
			api.application.one.useQuery({ applicationId: id }, { enabled: !!id }),
		mongo: () => api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id }),
		libsql: () => api.libsql.one.useQuery({ libsqlId: id }, { enabled: !!id }),
	};
	const { data, refetch } = queryMap[type]
		? queryMap[type]()
		: api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id });

	const mutationMap = {
		postgres: () => api.postgres.update.useMutation(),
		redis: () => api.redis.update.useMutation(),
		mysql: () => api.mysql.update.useMutation(),
		mariadb: () => api.mariadb.update.useMutation(),
		application: () => api.application.update.useMutation(),
		mongo: () => api.mongo.update.useMutation(),
		libsql: () => api.libsql.update.useMutation(),
	};
	const { mutateAsync } = mutationMap[type]
		? mutationMap[type]()
		: api.mongo.update.useMutation();

	const ids = {
		applicationId: id || "",
		postgresId: id || "",
		redisId: id || "",
		mysqlId: id || "",
		mariadbId: id || "",
		mongoId: id || "",
		libsqlId: id || "",
	};

	return { data, refetch, mutateAsync, ids };
};

/**
 * Runs a save with the shared loading, success and error handling of the
 * swarm settings forms.
 */
export const useSwarmSave = (successHeader: string, errorHeader: string) => {
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const run = async (save: () => Promise<unknown>) => {
		setSaving(true);
		setError(null);
		try {
			await save();
			notify("success", { header: successHeader });
		} catch (cause) {
			setError(
				cause instanceof Error && cause.message ? cause.message : errorHeader,
			);
		} finally {
			setSaving(false);
		}
	};
	return { saving, error, run, errorHeader };
};

export const SwarmForm = ({
	onSubmit,
	onClear,
	saving,
	error,
	errorHeader,
	submitLabel,
	children,
}: {
	onSubmit: () => void;
	onClear: () => void;
	saving: boolean;
	error: string | null;
	errorHeader: string;
	submitLabel: string;
	children: ReactNode;
}) => (
	<form
		onSubmit={(event) => {
			event.preventDefault();
			onSubmit();
		}}
	>
		<SpaceBetween size="l">
			{error && (
				<Alert type="error" header={errorHeader}>
					{error}
				</Alert>
			)}
			{children}
			<Box float="right">
				<SpaceBetween direction="horizontal" size="xs">
					<Button formAction="none" onClick={onClear}>
						Clear
					</Button>
					<Button variant="primary" loading={saving}>
						{submitLabel}
					</Button>
				</SpaceBetween>
			</Box>
		</SpaceBetween>
	</form>
);
