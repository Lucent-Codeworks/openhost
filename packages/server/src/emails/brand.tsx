const FONT =
	"-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/**
 * The openhost mark built from table cells and text rather than an image:
 * many mail clients block remote images and none render SVG reliably.
 */
export const BrandMark = ({ dark = false }: { dark?: boolean }) => (
	<table
		role="presentation"
		cellPadding={0}
		cellSpacing={0}
		style={{ margin: "0 auto", borderCollapse: "separate" }}
	>
		<tbody>
			<tr>
				<td
					style={{
						backgroundColor: "#0a66c2",
						borderRadius: 8,
						width: 32,
						height: 32,
						textAlign: "center",
						verticalAlign: "middle",
						color: "#ffffff",
						fontFamily: FONT,
						fontSize: 16,
						fontWeight: 700,
						lineHeight: "32px",
					}}
				>
					oh
				</td>
				<td
					style={{
						paddingLeft: 10,
						verticalAlign: "middle",
						color: dark ? "#ffffff" : "#09090b",
						fontFamily: FONT,
						fontSize: 22,
						fontWeight: 700,
						letterSpacing: "-0.02em",
					}}
				>
					openhost
				</td>
			</tr>
		</tbody>
	</table>
);
