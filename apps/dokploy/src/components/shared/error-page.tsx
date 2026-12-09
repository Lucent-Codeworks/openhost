import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useRouter } from "@tanstack/react-router";
import { Logo } from "~/components/shared/logo";

interface Props {
	statusCode?: number;
}

export function ErrorPage({ statusCode = 500 }: Props) {
	const router = useRouter();
	const notFound = statusCode === 404;
	return (
		<Box padding={{ vertical: "xxxl", horizontal: "l" }} textAlign="center">
			<SpaceBetween size="l" alignItems="center">
				<Logo />
				<Box variant="h1" fontSize="display-l">
					{statusCode}
				</Box>
				<Box variant="p" color="text-body-secondary">
					{notFound
						? "We couldn't find that page."
						: "Something went wrong. Try again, or go back to your projects."}
				</Box>
				<SpaceBetween direction="horizontal" size="xs">
					{!notFound && (
						<Button onClick={() => router.invalidate()}>Try again</Button>
					)}
					<Button
						variant="primary"
						onClick={() => router.navigate({ to: "/dashboard/projects" })}
					>
						Go to projects
					</Button>
				</SpaceBetween>
			</SpaceBetween>
		</Box>
	);
}
