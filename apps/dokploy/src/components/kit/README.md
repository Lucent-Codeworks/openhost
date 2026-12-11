# Cloudscape conventions

openhost's UI is built on [Cloudscape](https://cloudscape.design)
(`@cloudscape-design/components`). The old shadcn/Radix UI has been removed;
don't add `sonner`, `radix-ui`, `cmdk`, `vaul` or a `~/components/ui/` folder
back.

The finished product should read as one console. When in doubt, copy what
`components/console/projects/` does.

## Rules

- **Keep every exported name and prop working.** Other folders import your
  components. You may add props; don't rename or remove them. If a dialog used
  to render its own trigger button, it still does (as a Cloudscape `Button`).
- **Imports:** default imports per component, e.g.
  `import Button from "@cloudscape-design/components/button";`.
- **Layout:** `SpaceBetween`, `ColumnLayout`, `Grid`, `Box`, `Container`,
  `Header`, `ExpandableSection`, `Tabs`. Tailwind is allowed only for layout
  Cloudscape can't express (`flex`, `grid`, `gap-*`, `min-w-0`, widths,
  `truncate`). No Tailwind colours, borders, shadows, radii or font sizes;
  use Cloudscape components, `Box` variants/colors, or tokens from
  `@cloudscape-design/design-tokens` in `style` when you must.
- **Text:** `Box variant="p" | "small" | "code" | "h3" …`,
  `color="text-body-secondary"` for secondary text. Sentence case.
- **Icons:** Cloudscape `Icon`/`iconName` when a name fits (see
  `node_modules/@cloudscape-design/components/icon/generated/icons.d.ts`,
  plus common ones: add-plus, edit, remove, copy, download, upload, refresh,
  settings, search, external, status-*, close, angle-down, lock-private,
  key, file, folder, notification, user-profile, support). Otherwise wrap a
  lucide icon: `<Icon svg={<GitBranch />} />`. Brand logos (GitHub etc.) may
  stay as SVG components.
- **Notifications:** never `toast`. Use `notify(type, { header, content? })`
  from `~/components/console/notify` (types: success, error, warning, info,
  in-progress). Errors that belong to a form or modal go in an `Alert` inside
  it instead. Success and info flashes dismiss themselves after 5 seconds;
  errors and warnings stay until dismissed.
- **Buttons inside a `<form>`:** a Cloudscape `Button` defaults to
  `type="submit"` inside a native form, so any button there submits it.
  Give every button that isn't the submit button `formAction="none"`
  (show/hide toggles, "Regenerate", dialog triggers, header actions). The
  submit button itself shouldn't also call submit in `onClick`, or the form
  submits twice; leave it as a plain submit so Enter still works. Buttons
  inside a `Modal` render in a portal, outside the form, and are unaffected.
- **Code comments:** follow the repo CLAUDE.md: comment only the non-obvious
  "why", no section dividers, no change-describing comments.

## Component mapping

| shadcn / old                         | Cloudscape                                                 |
| ------------------------------------ | ---------------------------------------------------------- |
| `Card` / `CardHeader` / `CardTitle`  | `Container` with `header={<Header description actions>}`   |
| page title blocks                    | `Header variant="h1"` (pages) / `"h2"` (containers)        |
| `Button`                             | `Button` (`variant="primary"` for the main action, `"normal"`, `"link"`, `"icon"`, `"inline-link"`) |
| `Dialog` / `Sheet`                   | `Modal` (controlled) + `ModalFooter` from `~/components/kit/modal-footer` |
| `DialogTrigger asChild`              | `Trigger` from `~/components/kit/trigger`                   |
| `AlertDialog` / confirm              | `DialogAction` from `~/components/shared/dialog-action` (already Cloudscape; supports `children` trigger or controlled `open`/`onOpenChange`) |
| `AlertBlock`                         | already Cloudscape; or use `Alert` directly                 |
| `Form` + `FormField` (react-hook-form) | `RhfInput`, `RhfTextarea`, `RhfSelect`, `RhfMultiselect`, `RhfToggle`, `RhfCheckbox`, `RhfCustom` from `~/components/kit/rhf`, inside `<form>` + `SpaceBetween size="l"`; page forms use `Form` with `actions` |
| `Input` / `Textarea` / `Select`      | `Input` / `Textarea` / `Select` (`filteringType="auto"` for long lists) |
| `Switch`                             | `Toggle`                                                    |
| `Checkbox` / `RadioGroup`            | `Checkbox` / `RadioGroup` or `Tiles`                        |
| `Command` + `Popover` combobox        | `Select`/`Multiselect` with filtering, or `Autosuggest`     |
| `DropdownMenu`                       | `ButtonDropdown` (row actions → one "Actions" dropdown in the header, AWS style) |
| `Table`                              | `Table` + `useCollection` (`@cloudscape-design/collection-hooks`); `Pagination`, `CollectionPreferences` + `useCollectionPreferences` from `~/components/console/shared/use-collection-preferences` for full-page tables |
| list of cards                        | `Cards` or `Table`                                          |
| `Tabs`                               | `Tabs`                                                      |
| `Badge`                              | `Badge` (`color`: blue, grey, green, red) or `StatusIndicator` for states |
| status dots / state text             | `StatusIndicator` (success, error, warning, info, stopped, pending, in-progress, loading) |
| `Tooltip`                            | `Popover` (`triggerType="custom"`, `dismissButton={false}`, `size="small"`) or a plain `title` for trivial cases |
| `Skeleton` / spinners                | `Spinner`, `StatusIndicator type="loading"`, `Table loading` |
| `Progress`                           | `ProgressBar`                                               |
| `Accordion` / `Collapsible`          | `ExpandableSection`                                         |
| key/value detail blocks              | `KeyValuePairs`                                             |
| copy buttons                         | `CopyToClipboard`                                           |
| file inputs / dropzones              | `FileUpload`                                                |
| date pickers                         | `DatePicker` / `DateRangePicker`                            |
| empty states                         | `Box textAlign="center"` with a bold title, a sentence and an optional action |
| links to routes                      | `Link href onFollow={useFollow()}` from `~/components/console/use-follow` (keeps client-side routing) |
| relative dates                       | `RelativeTime` from `~/components/console/shared/relative-time` |
| tags                                 | `TagLabel` from `~/components/console/shared/tag-label`     |

Keep `~/components/shared/code-editor` (CodeMirror) for code; wrap it in a
`FormField`. Charts stay on recharts (`~/components/ui/chart` is allowed).

## Dialog pattern

```tsx
export const EditThing = ({ id, children, open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => { setOwnOpen(next); onOpenChange?.(next); };
	return (
		<>
			<Trigger onOpen={() => setVisible(true)}>
				{children ?? <Button>Edit</Button>}
			</Trigger>
			<Modal visible={visible} onDismiss={() => setVisible(false)} header="Edit thing"
				footer={<ModalFooter onCancel={() => setVisible(false)} primaryLabel="Save" onPrimary={submit} loading={isPending} />}>
				<form onSubmit={(e) => { e.preventDefault(); submit(); }}>
					<SpaceBetween size="l">…fields…</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
```

Menus: a `ButtonDropdown` item can't host a trigger element, so open dialogs
from `onItemClick` through their controlled `open`/`onOpenChange` props.

## Checking your work

- `npx tsc --noEmit -p .` from `apps/dokploy` should report no errors.
- `npx biome check --write <your files>` on the files you changed, not whole
  directories (`--unsafe` rewrites can break unrelated files). CI's `format`
  job runs `biome format` on the whole repo, so formatting must be clean.
