export const MIN_PASSPHRASE_LENGTH = 12;

export const isPassphraseValid = (value: string, confirm: string) =>
	value.length >= MIN_PASSPHRASE_LENGTH && value === confirm;

/**
 * Password managers fill the first password field after a username; this
 * hidden field takes the username so the passphrase isn't overwritten.
 */
export const AutofillDecoy = () => (
	<input
		type="text"
		name="username"
		autoComplete="username"
		tabIndex={-1}
		aria-hidden="true"
		readOnly
		className="sr-only"
	/>
);
