import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import RadioGroup from "@cloudscape-design/components/radio-group";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { useEffect, useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import {
	type CreatableType,
	formatArg,
	KEY_TYPES,
	keyLabel,
	type NewKey,
	newKeyCommands,
	newKeyProblem,
	type RedisText,
	typeLabel,
} from "./redis-code";
import { useRedisEditor } from "./redis-context";
import { RunCommandsModal } from "./run-commands-modal";

export type KeyAction =
	| { type: "create" }
	| { type: "rename"; key: RedisText }
	| { type: "ttl"; key: RedisText; ttl: number }
	| { type: "copy"; key: RedisText }
	| { type: "delete"; keys: RedisText[] }
	| { type: "flushdb" };

const EMPTY_KEY: NewKey = {
	name: "",
	type: "string",
	ttlSeconds: "",
	value: "",
	pairs: [["", ""]],
	items: [],
};

const PairsEditor = ({
	pairs,
	onChange,
	labels,
}: {
	pairs: [string, string][];
	onChange: (pairs: [string, string][]) => void;
	labels: [string, string];
}) => (
	<SpaceBetween size="xs">
		{pairs.map(([a, b], i) => (
			<div
				key={i}
				className="grid items-center gap-2"
				style={{ gridTemplateColumns: "1fr 1fr auto" }}
			>
				<Input
					value={a}
					placeholder={labels[0]}
					ariaLabel={`${labels[0]} ${i + 1}`}
					onChange={({ detail }) =>
						onChange(pairs.map((p, j) => (j === i ? [detail.value, p[1]] : p)))
					}
				/>
				<Input
					value={b}
					placeholder={labels[1]}
					ariaLabel={`${labels[1]} ${i + 1}`}
					onChange={({ detail }) =>
						onChange(pairs.map((p, j) => (j === i ? [p[0], detail.value] : p)))
					}
				/>
				<Button
					variant="icon"
					iconName="remove"
					ariaLabel={`Remove row ${i + 1}`}
					disabled={pairs.length === 1}
					onClick={() => onChange(pairs.filter((_, j) => j !== i))}
				/>
			</div>
		))}
		<Button iconName="add-plus" onClick={() => onChange([...pairs, ["", ""]])}>
			Add row
		</Button>
	</SpaceBetween>
);

const CreateKeyModal = ({ onClose }: { onClose: () => void }) => {
	const { redisId, db, selectKey } = useRedisEditor();
	const utils = api.useUtils();
	const [key, setKey] = useState<NewKey>(EMPTY_KEY);
	const [itemsText, setItemsText] = useState("");
	const update = (patch: Partial<NewKey>) =>
		setKey((k) => ({ ...k, ...patch }));

	useEffect(() => {
		update({ items: itemsText.split("\n") });
	}, [itemsText]);

	const pairLabels: Record<string, [string, string]> = {
		hash: ["Field", "Value"],
		zset: ["Member", "Score"],
		stream: ["Field", "Value"],
	};

	return (
		<RunCommandsModal
			visible
			onDismiss={onClose}
			header="Create key"
			commands={newKeyCommands(key)}
			problem={newKeyProblem(key)}
			confirmLabel="Create key"
			successMessage={`Created ${key.name}`}
			failureOutputs={{ "(nil)": "A key with this name already exists." }}
			beforeRun={async () => {
				const existing = await utils.redisEditor.key.fetch({
					redisId,
					db,
					key: { v: key.name },
					limit: 1,
				});
				return existing.value.kind === "missing"
					? null
					: `A key named "${key.name}" already exists (${typeLabel(existing.type)}).`;
			}}
			onDone={() => selectKey({ v: key.name })}
		>
			<SpaceBetween size="m">
				<div
					className="grid gap-4"
					style={{ gridTemplateColumns: "2fr 1fr 1fr" }}
				>
					<FormField label="Key name">
						<Input
							value={key.name}
							placeholder="user:1001"
							autoFocus
							onChange={({ detail }) => update({ name: detail.value })}
						/>
					</FormField>
					<FormField label="Type">
						<Select
							selectedOption={{ value: key.type, label: typeLabel(key.type) }}
							options={KEY_TYPES.map((t) => ({
								value: t,
								label: typeLabel(t),
							}))}
							onChange={({ detail }) =>
								update({ type: detail.selectedOption.value as CreatableType })
							}
						/>
					</FormField>
					<FormField
						label="Expires after"
						description="Seconds; empty for never"
					>
						<Input
							value={key.ttlSeconds}
							inputMode="numeric"
							placeholder="Never"
							onChange={({ detail }) => update({ ttlSeconds: detail.value })}
						/>
					</FormField>
				</div>
				{key.type === "string" && (
					<FormField label="Value" stretch>
						<Textarea
							value={key.value}
							rows={5}
							onChange={({ detail }) => update({ value: detail.value })}
						/>
					</FormField>
				)}
				{key.type === "ReJSON-RL" && (
					<FormField label="JSON document" stretch>
						<CodeEditor
							language="json"
							value={key.value}
							onChange={(value) => update({ value })}
							wrapperClassName="h-40"
						/>
					</FormField>
				)}
				{(key.type === "list" || key.type === "set") && (
					<FormField
						label={key.type === "list" ? "Items" : "Members"}
						description="One per line."
						stretch
					>
						<Textarea
							value={itemsText}
							rows={5}
							onChange={({ detail }) => setItemsText(detail.value)}
						/>
					</FormField>
				)}
				{pairLabels[key.type] && (
					<FormField
						label={
							key.type === "zset"
								? "Members"
								: key.type === "stream"
									? "First entry"
									: "Fields"
						}
						stretch
					>
						<PairsEditor
							pairs={key.pairs}
							labels={pairLabels[key.type] as [string, string]}
							onChange={(pairs) => update({ pairs })}
						/>
					</FormField>
				)}
			</SpaceBetween>
		</RunCommandsModal>
	);
};

const RenameModal = ({
	keyName,
	onClose,
	copy,
}: {
	keyName: RedisText;
	onClose: () => void;
	copy?: boolean;
}) => {
	const { selectKey } = useRedisEditor();
	const [name, setName] = useState(
		keyName.b ? "" : `${keyName.v}${copy ? ":copy" : ""}`,
	);
	const [replace, setReplace] = useState(false);
	const target = formatArg(name);
	const source = formatArg(keyName);
	const commands = copy
		? `COPY ${source} ${target}${replace ? " REPLACE" : ""}`
		: `${replace ? "RENAME" : "RENAMENX"} ${source} ${target}`;
	return (
		<RunCommandsModal
			visible
			onDismiss={onClose}
			header={
				copy ? `Duplicate ${keyLabel(keyName)}` : `Rename ${keyLabel(keyName)}`
			}
			commands={commands}
			problem={
				!name
					? "Enter a key name."
					: !keyName.b && name === keyName.v
						? "Choose a different name."
						: null
			}
			confirmLabel={copy ? "Duplicate" : "Rename"}
			successMessage={copy ? `Copied to ${name}` : `Renamed to ${name}`}
			failureOutputs={{
				"(integer) 0": `A key named "${name}" already exists.`,
			}}
			onDone={() => selectKey({ v: name })}
			description={
				copy
					? "Copies the value and its expiry to a new key (COPY needs Redis 6.2 or newer)."
					: "The value and expiry stay the same."
			}
		>
			<SpaceBetween size="m">
				<FormField label="New key name">
					<Input
						value={name}
						autoFocus
						onChange={({ detail }) => setName(detail.value)}
					/>
				</FormField>
				<RadioGroup
					value={replace ? "replace" : "keep"}
					onChange={({ detail }) => setReplace(detail.value === "replace")}
					items={[
						{
							value: "keep",
							label: "Stop if the name is taken",
						},
						{
							value: "replace",
							label: "Overwrite a key with that name",
							description: "The other key's value is lost.",
						},
					]}
				/>
			</SpaceBetween>
		</RunCommandsModal>
	);
};

const TtlModal = ({
	keyName,
	ttl,
	onClose,
}: {
	keyName: RedisText;
	ttl: number;
	onClose: () => void;
}) => {
	const [mode, setMode] = useState(ttl > 0 ? "expire" : "persist");
	const [seconds, setSeconds] = useState(
		ttl > 0 ? String(Math.ceil(ttl / 1000)) : "3600",
	);
	const k = formatArg(keyName);
	const n = Number(seconds);
	return (
		<RunCommandsModal
			visible
			onDismiss={onClose}
			header={`Expiry of ${keyLabel(keyName)}`}
			commands={
				mode === "persist"
					? `PERSIST ${k}`
					: `EXPIRE ${k} ${Math.round(n) || 0}`
			}
			problem={
				mode === "expire" && !(n > 0)
					? "Enter a positive number of seconds."
					: null
			}
			confirmLabel="Save expiry"
			successMessage="Expiry updated"
		>
			<SpaceBetween size="m">
				<RadioGroup
					value={mode}
					onChange={({ detail }) => setMode(detail.value)}
					items={[
						{ value: "persist", label: "Never expires" },
						{ value: "expire", label: "Expires after a number of seconds" },
					]}
				/>
				{mode === "expire" && (
					<FormField label="Seconds from now">
						<Input
							value={seconds}
							inputMode="numeric"
							onChange={({ detail }) => setSeconds(detail.value)}
						/>
					</FormField>
				)}
			</SpaceBetween>
		</RunCommandsModal>
	);
};

export const KeyActionModal = ({
	action,
	onClose,
}: {
	action: KeyAction | null;
	onClose: () => void;
}) => {
	const { db, selectKey, selectedKey } = useRedisEditor();
	if (!action) return null;
	switch (action.type) {
		case "create":
			return <CreateKeyModal onClose={onClose} />;
		case "rename":
			return <RenameModal keyName={action.key} onClose={onClose} />;
		case "copy":
			return <RenameModal keyName={action.key} onClose={onClose} copy />;
		case "ttl":
			return (
				<TtlModal keyName={action.key} ttl={action.ttl} onClose={onClose} />
			);
		case "delete": {
			const many = action.keys.length > 1;
			return (
				<RunCommandsModal
					visible
					onDismiss={onClose}
					header={
						many
							? `Delete ${action.keys.length} keys`
							: `Delete ${keyLabel(action.keys[0] as RedisText)}`
					}
					commands={`UNLINK ${action.keys.map(formatArg).join(" ")}`}
					confirmLabel="Delete"
					successMessage={
						many ? `Deleted ${action.keys.length} keys` : "Key deleted"
					}
					danger
					onDone={() => {
						if (
							selectedKey &&
							action.keys.some(
								(k) => k.v === selectedKey.v && !!k.b === !!selectedKey.b,
							)
						) {
							selectKey(null);
						}
					}}
				/>
			);
		}
		case "flushdb":
			return (
				<RunCommandsModal
					visible
					onDismiss={onClose}
					header={`Empty database ${db}`}
					description={
						<>
							Deletes every key in database {db}. Other databases are left
							alone; use <Box variant="code">FLUSHALL</Box> in the console to
							empty all of them.
						</>
					}
					commands="FLUSHDB"
					confirmLabel="Delete all keys"
					successMessage={`Database ${db} emptied`}
					danger
					onDone={() => selectKey(null)}
				/>
			);
	}
};
