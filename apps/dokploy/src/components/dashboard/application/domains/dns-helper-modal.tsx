import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";

interface Props {
	domain: {
		host: string;
		https: boolean;
		path?: string;
	};
	serverIp?: string;
	/** Replaces the default icon button, e.g. with a menu item. */
	children?: React.ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const DnsHelperModal = ({
	domain,
	serverIp,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const url = `${domain.https ? "https://" : "http://"}${domain.host}${domain.path || "/"}`;

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button
						variant="icon"
						iconName="status-info"
						ariaLabel="DNS setup guide"
						onClick={() => setVisible(true)}
					/>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header={
					<Header description={`Point ${domain.host} at your server.`}>
						DNS setup guide
					</Header>
				}
				footer={
					<ModalFooter onCancel={() => setVisible(false)} cancelLabel="Close" />
				}
			>
				<SpaceBetween size="l">
					<Alert type="info">
						To make your domain reachable, add these DNS records at your domain
						provider (for example Cloudflare, GoDaddy or Namecheap).
					</Alert>
					<Container
						header={
							<Header
								variant="h3"
								description="Create an A record that points your domain to the server's IP address."
							>
								1. Add an A record
							</Header>
						}
					>
						<KeyValuePairs
							columns={3}
							items={[
								{ label: "Type", value: "A" },
								{
									label: "Name",
									value: `@ or ${domain.host.split(".")[0]}`,
								},
								{
									label: "Value",
									value: serverIp ? (
										<CopyToClipboard
											variant="inline"
											textToCopy={serverIp}
											copySuccessText="Copied the IP address"
											copyErrorText="Couldn't copy the IP address"
										/>
									) : (
										"Your server IP"
									),
								},
							]}
						/>
					</Container>
					<Container
						header={
							<Header variant="h3" description="After adding the records:">
								2. Verify the configuration
							</Header>
						}
					>
						<ul className="list-disc pl-5">
							<li>
								<Box variant="span">
									Wait for DNS propagation (usually 15–30 minutes).
								</Box>
							</li>
							<li>
								<Box variant="span">
									Test your domain by visiting <Box variant="code">{url}</Box>
								</Box>
							</li>
							<li>
								<Box variant="span">
									Use a DNS lookup tool to verify your records.
								</Box>
							</li>
						</ul>
					</Container>
				</SpaceBetween>
			</Modal>
		</>
	);
};
