import { useInstanceNameStore } from "@/store/instance-name";

function formatPageTitle(title: string, instanceName: string) {
  if (!instanceName || instanceName === "Kaneo") return title;
  return `${title} · ${instanceName}`;
}

export default function PageTitle({ title }: { title?: string }) {
  const instanceName = useInstanceNameStore((state) => state.instanceName);
  if (!title) return null;

  return <title>{formatPageTitle(title, instanceName)}</title>;
}
