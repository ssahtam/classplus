import { PortalMode } from "@/components/student/PortalMode";
import { studentPortalEnabled } from "@/lib/student-portal/server-config";

export const dynamic = "force-dynamic";
export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalMode enabled={studentPortalEnabled()}>{children}</PortalMode>;
}
