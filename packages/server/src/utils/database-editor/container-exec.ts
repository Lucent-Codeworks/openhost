import { spawn } from "node:child_process";
import { quote } from "shell-quote";
import { ExecError } from "../process/ExecError";
import { execAsyncRemote } from "../process/execAsync";

export type ContainerExecResult = {
	stdout: string;
	stderr: string;
	exitCode: number;
	/** Set when stdout passed `maxOutputBytes` and the process was stopped. */
	truncated: boolean;
};

type Options = {
	serverId?: string | null;
	containerId: string;
	user?: string;
	args: string[];
	input: string;
	timeoutMs?: number;
	maxOutputBytes?: number;
};

/**
 * Runs a command inside a container with `input` on stdin and never throws on
 * a non-zero exit, so callers can read the output written before a failure.
 */
export const execInContainer = async ({
	serverId,
	containerId,
	user,
	args,
	input,
	timeoutMs = 120_000,
	maxOutputBytes = 32 * 1024 * 1024,
}: Options): Promise<ContainerExecResult> => {
	const dockerArgs = [
		"exec",
		"-i",
		...(user ? ["--user", user] : []),
		containerId,
		...args,
	];

	if (serverId) {
		try {
			const { stdout, stderr } = await execAsyncRemote(
				serverId,
				`docker ${quote(dockerArgs)}`,
				undefined,
				input,
			);
			return { stdout, stderr, exitCode: 0, truncated: false };
		} catch (error) {
			if (error instanceof ExecError && error.exitCode !== undefined) {
				return {
					stdout: error.stdout ?? "",
					stderr: error.stderr ?? "",
					exitCode: error.exitCode,
					truncated: false,
				};
			}
			throw error;
		}
	}

	return new Promise((resolve, reject) => {
		const child = spawn("docker", dockerArgs);
		const stdout: Buffer[] = [];
		const stderr: Buffer[] = [];
		let size = 0;
		let truncated = false;
		const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);

		child.stdout.on("data", (chunk: Buffer) => {
			if (truncated) return;
			size += chunk.length;
			stdout.push(chunk);
			if (size > maxOutputBytes) {
				truncated = true;
				child.kill("SIGKILL");
			}
		});
		child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
		child.on("error", (error) => {
			clearTimeout(timer);
			reject(error);
		});
		child.on("close", (code, signal) => {
			clearTimeout(timer);
			const err = Buffer.concat(stderr).toString();
			resolve({
				stdout: Buffer.concat(stdout).toString(),
				stderr:
					signal && !truncated
						? `${err}\nThe query was stopped after ${Math.round(timeoutMs / 1000)} seconds.`
						: err,
				exitCode: code ?? 1,
				truncated,
			});
		});
		child.stdin.on("error", () => {});
		child.stdin.end(input);
	});
};
