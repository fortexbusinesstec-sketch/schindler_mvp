import { EquipmentTemplates } from "@/components/admin/equipment-templates"
import AdminLayout from "@/components/admin-layout"

export default async function EquipmentTemplatesPage() {
  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-6xl px-6 py-8">
          <EquipmentTemplates />
        </div>
      </div>
    </AdminLayout>
  )
}
