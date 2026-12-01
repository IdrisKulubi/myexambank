import FeatureRequestsAdmin from "@/components/admin/FeatureRequestsAdmin";
import AdminPageHeading from "@/components/admin/AdminPageHeading";

export default function FeatureRequestsAdminPage() {
  return (
    <>
      <AdminPageHeading title="Requests" subtitle="What students would like to see on MyExamHub." />
      <FeatureRequestsAdmin />
    </>
  );
}
