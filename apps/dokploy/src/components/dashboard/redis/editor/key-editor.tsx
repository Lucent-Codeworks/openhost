import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import { keepPreviousData } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "~/utils/api";
import { type KeyAction, KeyActionModal } from "./key-actions";
import {
	formatArg,
	formatBytes,
	formatTtl,
	keyLabel,
	lengthLabel,
	type RedisText,
	typeLabel,
} from "./redis-code";
import { useRedisEditor } from "./redis-context";
import { type GridParams, ValueGrid } from "./value-grid";
import { ValueStream } from "./value-stream";
import { ValueText } from "./value-text";

/** Console commands that show a module type's value. */
const MODULE_COMMANDS: Record<string, (k: string) => string> = {
	"TSDB-TYPE": (k) => `TS.INFO ${k}\nTS.RANGE ${k} - + COUNT 100`,
	"MBbloom--": (k) => `BF.INFO ${k}`,
	MBbloomCF: (k) => `CF.INFO ${k}`,
	vectorset: (k) => `VINFO ${k}\nVCARD ${k}`,
};

const READ_COMMANDS: Record<string, (k: string) => string> = {
	string: (k) => `GET ${k}`,
	hash: (k) => `HGETALL ${k}`,
	list: (k) => `LRANGE ${k} 0 99`,
	set: (k) => `SMEMBERS ${k}`,
	zset: (k) => `ZRANGE ${k} 0 99 WITHSCORES`,
	stream: (k) => `XREVRANGE ${k} + - COUNT 20`,
	"ReJSON-RL": (k) => `JSON.GET ${k} $`,
	...MODULE_COMMANDS,
};

export const KeyEditor = ({ keyName }: { keyName: RedisText }) => {
	const { redisId, db, canWrite, openInConsole } = useRedisEditor();
	const [params, setParams] = useState<GridParams>({
		offset: 0,
		limit: 500,
		match: "*",
	});
	const [action, setAction] = useState<KeyAction | null>(null);

	const detail = api.redisEditor.key.useQuery(
		{
			redisId,
			db,
			key: keyName,
			offset: params.offset,
			limit: params.limit,
			match: params.match,
			cursor: "0",
		},
		{
			placeholderData: keepPreviousData,
			refetchOnWindowFocus: false,
			retry: false,
		},
	);

	if (detail.isLoading) {
		return (
			<Box textAlign="center" padding="xxl">
				<Spinner size="large" />
			</Box>
		);
	}
	if (detail.error) {
		return (
			<Alert type="error" header="Couldn't load the key">
				{detail.error.message}
			</Alert>
		);
	}
	const d = detail.data;
	if (!d) return null;

	if (d.value.kind === "missing") {
		return (
			<Box textAlign="center" padding="xxl" color="text-body-secondary">
				<b>{keyLabel(keyName)} doesn't exist</b>
				<Box variant="p" color="text-body-secondary">
					It may have expired or been deleted.
				</Box>
			</Box>
		);
	}

	const k = formatArg(d.key);
	const reload = () => detail.refetch();
	const facts = [
		typeLabel(d.type),
		lengthLabel(d.type, d.length),
		d.ttl >= 0 ? `expires in ${formatTtl(d.ttl)}` : "no expiry",
		d.memory !== null ? `${formatBytes(d.memory)} in memory` : "",
		d.encoding ? `${d.encoding} encoding` : "",
	].filter(Boolean);

	const body = (() => {
		switch (d.value.kind) {
			case "string":
			case "json":
				return (
					<ValueText key={`${d.key.v}:${d.type}`} detail={d} reload={reload} />
				);
			case "hash":
			case "list":
			case "set":
			case "zset":
				return (
					<ValueGrid
						detail={d}
						params={params}
						setParams={setParams}
						reload={reload}
						reloading={detail.isFetching}
					/>
				);
			case "stream":
				return <ValueStream detail={d} reload={reload} />;
			default:
				return (
					<Alert
						type="info"
						header={`${typeLabel(d.type)} values can't be edited here`}
						action={
							<Button
								onClick={() =>
									openInConsole(READ_COMMANDS[d.type]?.(k) ?? `TYPE ${k}`)
								}
							>
								Open in console
							</Button>
						}
					>
						This key belongs to a Redis module. Use the console to read and
						change it.
					</Alert>
				);
		}
	})();

	return (
		<SpaceBetween size="m">
			<Header
				variant="h3"
				description={facts.join(" · ")}
				actions={
					<SpaceBetween direction="horizontal" size="xs">
						<Button
							iconName="refresh"
							ariaLabel="Reload the value"
							loading={detail.isFetching}
							onClick={() => void reload()}
						/>
						<Button
							iconName="script"
							onClick={() =>
								openInConsole(READ_COMMANDS[d.type]?.(k) ?? `TYPE ${k}`)
							}
						>
							Console
						</Button>
						{canWrite && (
							<ButtonDropdown
								items={[
									{
										id: "ttl",
										text: d.ttl >= 0 ? "Change expiry" : "Set expiry",
									},
									{ id: "rename", text: "Rename" },
									{ id: "copy", text: "Duplicate" },
									{ id: "delete", text: "Delete key" },
								]}
								onItemClick={({ detail: item }) => {
									if (item.id === "ttl")
										setAction({ type: "ttl", key: d.key, ttl: d.ttl });
									else if (item.id === "rename")
										setAction({ type: "rename", key: d.key });
									else if (item.id === "copy")
										setAction({ type: "copy", key: d.key });
									else setAction({ type: "delete", keys: [d.key] });
								}}
							>
								Key actions
							</ButtonDropdown>
						)}
					</SpaceBetween>
				}
			>
				<span style={{ wordBreak: "break-all" }}>{keyLabel(d.key)}</span>
			</Header>
			{body}
			<KeyActionModal
				action={action}
				onClose={() => {
					setAction(null);
					void reload();
				}}
			/>
		</SpaceBetween>
	);
};
