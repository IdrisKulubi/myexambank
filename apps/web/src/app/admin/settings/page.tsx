import SettingsAdmin from "@/components/admin/SettingsAdmin";
import AdminPageHeading from "@/components/admin/AdminPageHeading";

export default function SettingsAdminPage() {
  return (
    <>
      <AdminPageHeading title="Settings" subtitle="Switches that take effect immediately in the web and mobile apps." />
      <SettingsAdmin />
    </>
  );
}
