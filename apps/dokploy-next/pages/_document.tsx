import NextDocument, {
	type DocumentContext,
	type DocumentInitialProps,
	Head,
	Html,
	Main,
	NextScript,
} from "next/document";

const TITLE = "Dokploy";
const DESCRIPTION = "The Open Source alternative to Netlify, Vercel, Heroku.";

interface BaseUrlProps {
	baseUrl: string;
}

export default function Document({ baseUrl }: BaseUrlProps) {
	return (
		<Html lang="en" className="font-sans">
			<Head>
				<title>{TITLE}</title>
				<meta property="og:title" content={TITLE} />
				<meta property="og:description" content={DESCRIPTION} />
				<meta property="og:image" content={`${baseUrl}/og.png`} />
				<link rel="icon" href="/icon.svg" />
			</Head>
			<body className="flex h-full w-full flex-col font-sans">
				<Main />
				<NextScript />
			</body>
		</Html>
	);
}

Document.getInitialProps = async (
	ctx: DocumentContext,
): Promise<DocumentInitialProps & BaseUrlProps> => {
	const initialProps = await NextDocument.getInitialProps(ctx);
	const host = ctx.req?.headers?.host || "localhost:3000";
	const protocol = ctx.req?.headers?.["x-forwarded-proto"] || "http";
	return { ...initialProps, baseUrl: `${protocol}://${host}` };
};
