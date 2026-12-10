import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { colorBorderDividerDefault } from "@cloudscape-design/design-tokens";
import { useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import { formatBytes, type RedisKeyDetail } from "./redis-code";
import { useRedisEditor } from "./redis-context";

const prettyJson = (text: string) => {
	const trimmed = text.trim();
	if (!/^[[{]/.test(trimmed)) return null;
	try {
		return JSON.stringify(JSON.parse(trimmed), null, 2);
	} catch {
		return null;
	}
};

/** Editor for string and RedisJSON values. */
export const ValueText = ({
	detail,
	reload,
}: {
	detail: RedisKeyDetail;
	reload: () => Promise<unknown>;
}) => {
	const { redisId, db, canWrite, setDirty, refreshKeys } = useRedisEditor();
	const apply = api.redisEditor.applyChanges.useMutation();
	const value = detail.value;
	const isJson = value.kind === "json";
	const original =
		value.kind === "string"
			? value.value.v
			: value.kind === "json"
				? value.value
				: "";
	const binary = value.kind === "string" && !!value.value.b;
	const truncated = value.kind === "string" && value.truncated;
	const pretty = useMemo(
		() => (isJson || binary ? null : prettyJson(original)),
		[original, isJson, binary],
	);

	const [mode, setMode] = useState<"raw" | "json">(pretty ? "json" : "raw");
	const [text, setText] = useState(original);
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		setText(mode === "json" && pretty ? pretty : original);
		setError(null);
	}, [original]);

	const baseline = mode === "json" && pretty ? pretty : original;
	const dirty = text !== baseline;
	const editable = canWrite && !truncated;

	useEffect(() => {
		setDirty(dirty);
	}, [dirty, setDirty]);
	useEffect(() => () => setDirty(false), [setDirty]);

	const switchMode = (next: "raw" | "json") => {
		if (next === mode) return;
		if (next === "json") {
			const formatted = prettyJson(text);
			if (!formatted) {
				setError("The value isn't valid JSON, so it can't be formatted.");
				return;
			}
			setText(formatted);
		} else {
			const formatted = prettyJson(text);
			setText(formatted && text === pretty ? original : text);
		}
		setError(null);
		setMode(next);
	};

	const save = async () => {
		setError(null);
		let next = text;
		if (isJson || mode === "json") {
			try {
				const parsed = JSON.parse(text);
				// Store compact JSON unless the stored value was already formatted, so a save doesn't reformat it.
				if (!isJson && mode === "json")
					next = original.includes("\n") ? text : JSON.stringify(parsed);
			} catch (e) {
				setError(
					`The JSON isn't valid: ${e instanceof Error ? e.message : String(e)}`,
				);
				return;
			}
		}
		setSaving(true);
		try {
			await apply.mutateAsync({
				redisId,
				db,
				key: detail.key,
				type: detail.type,
				changes:
					value.kind === "json"
						? [{ op: "jsonset", value: next, expect: value.raw }]
						: [
								{
									op: "set",
									value: binary ? { v: next, b: true } : { v: next },
									expect: value.kind === "string" ? value.value : null,
								},
							],
			});
			notify("success", { header: "Value saved" });
			refreshKeys();
			await reload();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setSaving(false);
		}
	};

	return (
		<SpaceBetween size="s">
			<div className="flex flex-wrap items-center justify-between gap-2">
				{!isJson && !binary ? (
					<SegmentedControl
						selectedId={mode}
						label="Show as"
						options={[
							{ id: "raw", text: "Text" },
							{ id: "json", text: "JSON" },
						]}
						onChange={({ detail: d }) =>
							switchMode(d.selectedId as "raw" | "json")
						}
					/>
				) : (
					<span />
				)}
				{editable && (
					<SpaceBetween direction="horizontal" size="xs">
						<Button
							disabled={!dirty}
							onClick={() => {
								setText(baseline);
								setError(null);
							}}
						>
							Discard
						</Button>
						<Button
							variant="primary"
							disabled={!dirty}
							loading={saving}
							onClick={save}
						>
							Save
						</Button>
					</SpaceBetween>
				)}
			</div>
			{truncated && (
				<Alert type="info">
					This value is {formatBytes(detail.length)}; the first{" "}
					{formatBytes(1024 * 1024)} is shown and it can't be edited here. Use
					the console to change it.
				</Alert>
			)}
			{binary && (
				<Alert type="info">
					This value isn't text. It's shown the way redis-cli prints it (
					<Box variant="code">\xff</Box> is one byte), and your edits are read
					the same way.
				</Alert>
			)}
			{error && (
				<Alert
					type="error"
					header="Nothing was saved"
					dismissible
					onDismiss={() => setError(null)}
				>
					<span style={{ whiteSpace: "pre-wrap" }}>{error}</span>
				</Alert>
			)}
			<div
				style={{
					border: `1px solid ${colorBorderDividerDefault}`,
					borderRadius: 8,
					overflow: "hidden",
				}}
			>
				<CodeEditor
					language={isJson || mode === "json" ? "json" : "text"}
					value={text}
					onChange={setText}
					editable={editable}
					lineWrapping
					height="calc(100vh - 470px)"
					wrapperClassName="min-h-[240px]"
				/>
			</div>
			<Box variant="small" color="text-body-secondary">
				{isJson
					? "Saving replaces the whole document. It only saves if nobody changed it since you loaded it."
					: "Saving keeps the key's expiry. It only saves if nobody changed the value since you loaded it."}
			</Box>
		</SpaceBetween>
	);
};
