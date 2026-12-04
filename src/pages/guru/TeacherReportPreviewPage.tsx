import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import OfficialReportPrint from "@/components/report/OfficialReportPrint";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Button } from "@/components/ui/button";

export default function TeacherReportPreviewPage() {
  const { studentId } = useParams<{ studentId: string }>();

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden no-print">
        <BilingualHeading
          idText="Pratinjau Cetak Rapor Resmi"
          enText="Official Report Card Preview"
          subtitleId="Pratinjau format cetak A4/F4 sebelum atau sesudah penerbitan"
          subtitleEn="A4/F4 print layout preview for teachers & admin"
        />
        <Button asChild variant="outline" className="rounded-xl w-fit bg-white">
          <Link to="/guru/penilaian">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Kembali ke Penilaian / Back
          </Link>
        </Button>
      </div>
      <OfficialReportPrint mode="staff" initialStudentId={studentId} />
    </div>
  );
}
