import { db } from '@/lib/db';
import AdminLayout from '@/components/admin-layout';
import { CompanyForm } from './client';

async function getCompanyProfile() {
  const result = await db.execute({
    sql: 'SELECT * FROM company_profile LIMIT 1',
    args: []
  });

  if (result.rows.length === 0) return null;
  return JSON.parse(JSON.stringify(result.rows[0]));
}

export default async function CompanyPage() {
  const company = await getCompanyProfile();

  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-4xl mx-auto px-6 py-8">
          <CompanyForm initialData={company} />
        </div>
      </div>
    </AdminLayout>
  );
}
