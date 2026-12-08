import {
	Body,
	Button,
	Container,
	Head,
	Heading,
	Hr,
	Html,
	Preview,
	Section,
	Tailwind,
	Text,
} from "@react-email/components";
import { emailTailwindConfig } from "../tailwind-config";

export type TemplateProps = {
	userName: string;
	returnUrl: string;
};

export const OnboardingReturnEmail = ({
	userName = "User",
	returnUrl = "https://example.com/dashboard/home",
}: TemplateProps) => {
	const previewText = "Connecting a server takes about 2 minutes";

	return (
		<Html>
			<Head />
			<Preview>{previewText}</Preview>
			<Tailwind config={emailTailwindConfig}>
				<Body className="bg-[#f4f4f5] my-auto mx-auto font-sans">
					<Container className="my-[40px] mx-auto max-w-[520px]">
						<Section className="bg-[#09090b] rounded-t-xl px-[40px] py-[32px] text-center">
							<Text className="text-white text-[24px] font-bold m-0">
								openhost
							</Text>
						</Section>

						<Section className="bg-white px-[40px] py-[32px]">
							<Heading className="text-[#09090b] text-[22px] font-semibold m-0 mb-[8px]">
								Connect your server to start deploying
							</Heading>
							<Text className="text-[#71717a] text-[14px] leading-[22px] m-0 mb-[24px]">
								Hello {userName}, you created an openhost account but haven't
								connected a server yet. When you're ready, connecting one takes
								about 2 minutes: run one command on the server, and openhost
								does the rest.
							</Text>

							<Section className="text-center mb-[24px]">
								<Button
									href={returnUrl}
									className="bg-[#09090b] rounded-lg text-white text-[14px] font-semibold no-underline text-center px-[24px] py-[12px]"
								>
									Continue setup
								</Button>
							</Section>

							<Section className="border border-solid border-[#e4e4e7] rounded-lg px-[20px] py-[16px] mb-[24px]">
								<Text className="text-[#09090b] text-[14px] font-semibold m-0 mb-[4px]">
									Still need a server?
								</Text>
								<Text className="text-[#71717a] text-[13px] leading-[20px] m-0">
									Any VPS with Ubuntu or Debian, 2 GB of RAM or more and 30 GB
									of disk works, from any provider.
								</Text>
							</Section>

							<Hr className="border-[#e4e4e7] my-[24px]" />

							<Text className="text-[#a1a1aa] text-[12px] leading-[18px] m-0">
								You're receiving this because you created an openhost account
								and haven't connected a server yet.
							</Text>
						</Section>

						<Section className="bg-[#fafafa] rounded-b-xl px-[40px] py-[24px] text-center border-t border-solid border-[#e4e4e7]">
							<Text className="text-[#a1a1aa] text-[12px] leading-[18px] m-0">
								This is an automated email from openhost.
							</Text>
						</Section>
					</Container>
				</Body>
			</Tailwind>
		</Html>
	);
};

export default OnboardingReturnEmail;
