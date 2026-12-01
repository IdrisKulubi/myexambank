import UploadsAdmin from "@/components/admin/UploadsAdmin";
import AdminPageHeading from "@/components/admin/AdminPageHeading";

export default function UploadsAdminPage() {
  return (
    <>
      <AdminPageHeading title="Uploads" subtitle="Papers students have uploaded. Approve them to publish, or reject with a reason." />
      <UploadsAdmin />
    </>
  );
}
