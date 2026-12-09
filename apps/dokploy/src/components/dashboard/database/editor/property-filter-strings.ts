import type { PropertyFilterProps } from "@cloudscape-design/components/property-filter";

// The app has no Cloudscape I18nProvider, so PropertyFilter needs its strings.
export const PROPERTY_FILTER_STRINGS: PropertyFilterProps.I18nStrings = {
	filteringAriaLabel: "Filter",
	dismissAriaLabel: "Dismiss",
	clearAriaLabel: "Clear",
	filteringPlaceholder: "Filter",
	groupValuesText: "Values",
	groupPropertiesText: "Columns",
	operatorsText: "Operators",
	operationAndText: "and",
	operationOrText: "or",
	operatorLessText: "Less than",
	operatorLessOrEqualText: "Less than or equal",
	operatorGreaterText: "Greater than",
	operatorGreaterOrEqualText: "Greater than or equal",
	operatorContainsText: "Contains",
	operatorDoesNotContainText: "Does not contain",
	operatorEqualsText: "Equals",
	operatorDoesNotEqualText: "Does not equal",
	operatorStartsWithText: "Starts with",
	operatorDoesNotStartWithText: "Does not start with",
	editTokenHeader: "Edit filter",
	propertyText: "Column",
	operatorText: "Operator",
	valueText: "Value",
	cancelActionText: "Cancel",
	applyActionText: "Apply",
	allPropertiesLabel: "All columns",
	tokenLimitShowMore: "Show more",
	tokenLimitShowFewer: "Show fewer",
	clearFiltersText: "Clear filters",
	removeTokenButtonAriaLabel: (token) =>
		`Remove filter ${token.propertyLabel ?? ""} ${token.operator} ${token.value}`,
	enteredTextLabel: (text) => `Use: "${text}"`,
	tokenEditorTokenActionsAriaLabel: (token) =>
		`Filter actions for ${token.propertyLabel ?? ""}`,
	tokenEditorTokenRemoveAriaLabel: (token) =>
		`Remove filter ${token.propertyLabel ?? ""}`,
	tokenEditorTokenRemoveLabel: "Remove filter",
	tokenEditorTokenRemoveFromGroupLabel: "Remove filter from group",
	tokenEditorAddNewTokenLabel: "Add new filter",
	tokenEditorAddTokenActionsAriaLabel: "Add filter actions",
	tokenEditorAddExistingTokenAriaLabel: (token) =>
		`Add filter ${token.propertyLabel ?? ""} to group`,
	tokenEditorAddExistingTokenLabel: (token) =>
		`Add filter ${token.propertyLabel ?? ""} ${token.operator} ${token.value} to group`,
};
