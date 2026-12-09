import { TemplateGenerator } from "~/components/dashboard/project/ai/template-generator";
import { api } from "~/utils/api";

interface Props {
	environmentId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const AddAiAssistant = (props: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	if (!permissions?.ai.read) return null;
	return <TemplateGenerator {...props} />;
};
