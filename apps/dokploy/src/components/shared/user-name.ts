export const userName = (user: { firstName: string; lastName: string }) =>
	[user.firstName, user.lastName].filter(Boolean).join(" ");
