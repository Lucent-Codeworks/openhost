import { TokenListField } from "~/components/kit/token-list-field";

/** Paths whose changes trigger a deployment, edited as a list of tokens. */
export const WatchPathsField = ({
	value,
	onChange,
	errorText,
}: {
	value: string[] | undefined;
	onChange: (paths: string[]) => void;
	errorText?: string;
}) => (
	<TokenListField
		value={value}
		onChange={onChange}
		errorText={errorText}
		label={
			<span>
				Watch paths <i>- optional</i>
			</span>
		}
		description="A new deployment starts when files in these paths change."
		placeholder="src/**, dist/*.js"
		emptyText="No watch paths. Every push deploys."
	/>
);
