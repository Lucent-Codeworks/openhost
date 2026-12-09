interface MatchWithData {
	loaderData?: unknown;
}

export const pageTitle = (_matches: MatchWithData[], title: string) => ({
	meta: [{ title: `${title} | openhost` }],
});
