import { AiConfigManager } from "@/components/admin/ai-config-manager"
import AdminLayout from "@/components/admin-layout"

export default async function AiConfigPage() {
  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-6xl px-6 py-8">
          <AiConfigManager />
        </div>
      </div>
    </AdminLayout>
  )
}
