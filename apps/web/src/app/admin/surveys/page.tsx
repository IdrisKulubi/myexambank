import AdminPageHeading from "@/components/admin/AdminPageHeading";
import SurveysAdmin from "@/components/admin/SurveysAdmin";

export default function SurveysAdminPage() {
  return (
    <>
      <AdminPageHeading title="Surveys" subtitle="What students told us in the in-app surveys." />
      <SurveysAdmin surveyKey="opportunities_v1" />
    </>
  );
}
