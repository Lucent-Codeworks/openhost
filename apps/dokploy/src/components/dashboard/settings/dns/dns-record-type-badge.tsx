import Badge, { type BadgeProps } from "@cloudscape-design/components/badge";

const recordTypeColors: Record<string, BadgeProps["color"]> = {
	A: "blue",
	AAAA: "blue",
	CNAME: "blue",
	MX: "green",
	TXT: "grey",
	NS: "grey",
	SRV: "green",
	CAA: "grey",
	PTR: "grey",
	SOA: "grey",
};

interface Props {
	type: string;
	/** Kept for existing callers; Cloudscape badges aren't restyled. */
	className?: string;
}

export const DnsRecordTypeBadge = ({ type }: Props) => {
	const upper = type.toUpperCase();
	return <Badge color={recordTypeColors[upper] ?? "grey"}>{upper}</Badge>;
};
