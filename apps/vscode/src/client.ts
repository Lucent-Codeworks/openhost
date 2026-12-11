import WebSocket from "ws";

export class OpenhostError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
	}
}

type Params = Record<string, string | number | boolean | undefined>;

export class OpenhostClient {
	readonly baseUrl: string;

	constructor(
		baseUrl: string,
		private readonly apiKey: string,
	) {
		this.baseUrl = baseUrl.replace(/\/+$/, "");
	}

	query<T>(procedure: string, input: Params = {}): Promise<T> {
		const search = new URLSearchParams();
		for (const [key, value] of Object.entries(input)) {
			if (value !== undefined) search.set(key, String(value));
		}
		const qs = search.size > 0 ? `?${search}` : "";
		return this.request<T>("GET", `/api/${procedure}${qs}`);
	}

	mutate<T = unknown>(procedure: string, input: object): Promise<T> {
		return this.request<T>("POST", `/api/${procedure}`, input);
	}

	socket(path: string, params: Params): WebSocket {
		const url = new URL(path, this.baseUrl);
		url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
		for (const [key, value] of Object.entries(params)) {
			if (value !== undefined) url.searchParams.set(key, String(value));
		}
		return new WebSocket(url, { headers: { "x-api-key": this.apiKey } });
	}

	private async request<T>(
		method: "GET" | "POST",
		path: string,
		body?: object,
	): Promise<T> {
		let res: Response;
		try {
			res = await fetch(`${this.baseUrl}${path}`, {
				method,
				headers: {
					"x-api-key": this.apiKey,
					...(body ? { "content-type": "application/json" } : {}),
				},
				body: body ? JSON.stringify(body) : undefined,
				signal: AbortSignal.timeout(30_000),
			});
		} catch (err) {
			throw new OpenhostError(
				`Can't reach ${this.baseUrl}: ${(err as Error).message}`,
				0,
			);
		}

		const text = await res.text();
		const data = text ? safeJson(text) : undefined;
		if (!res.ok) {
			const message =
				(data as { message?: string } | undefined)?.message ??
				`${res.status} ${res.statusText}`;
			throw new OpenhostError(readableError(message), res.status);
		}
		return data as T;
	}
}

// Database failures come back as Drizzle's "Failed query: <entire SQL>", which
// would fill a notification without saying what went wrong.
const readableError = (message: string): string => {
	if (message.startsWith("Failed query:")) {
		return "The server hit a database error. A pending migration is the usual cause; check the server logs.";
	}
	const firstLine = message.split("\n")[0] ?? message;
	return firstLine.length > 300 ? `${firstLine.slice(0, 300)}…` : firstLine;
};

const safeJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
};
