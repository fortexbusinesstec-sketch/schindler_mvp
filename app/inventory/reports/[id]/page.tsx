import AdminLayout from "@/components/admin-layout"
import ReportDetailPage from "@/components/reports/report-detail-page"

export const dynamic = 'force-dynamic'

export default async function ReportDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  return (
    <AdminLayout>
      <div className="flex-1 overflow-hidden">
        <ReportDetailPage workOrderId={id} />
      </div>
    </AdminLayout>
  )
}
