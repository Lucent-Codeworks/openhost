import Box from "@cloudscape-design/components/box";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { Link } from "@tanstack/react-router";
import type React from "react";
import { Flashbar } from "../console/flashbar";
import { Logo } from "../shared/logo";

/** Centred column for the signed-out screens: sign in, register, invitations. */
export const OnboardingLayout = ({
	children,
}: {
	children: React.ReactNode;
}) => (
	<div className="flex min-h-svh w-full flex-col items-center justify-center px-4 py-10">
		<div className="w-full max-w-md">
			<SpaceBetween size="l">
				<Box textAlign="center">
					<Link to="/" className="inline-flex items-center gap-2">
						<Logo className="size-10" />
						<Box variant="h2" tagOverride="span">
							openhost
						</Box>
					</Link>
				</Box>
				<Flashbar />
				{children}
			</SpaceBetween>
		</div>
	</div>
);
