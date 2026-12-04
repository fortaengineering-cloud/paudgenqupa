import OfficialReportPrint from "@/components/report/OfficialReportPrint";
import { BilingualHeading } from "@/components/shared/BilingualHeading";

export default function ParentReportPage() {
  return (
    <div className="space-y-5">
      <div className="print:hidden no-print">
        <BilingualHeading
          idText="Rapor Digital Resmi"
          enText="Official Digital Report Card"
          subtitleId="Lihat capaian perkembangan, berikan tanggapan, dan cetak PDF A4/F4"
          subtitleEn="View progress report, submit feedback & print A4/F4 PDF"
        />
      </div>
      <OfficialReportPrint mode="parent" />
    </div>
  );
}
