import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAdminRequest } from '@/lib/auth/guards';

export async function GET(request: Request) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const result = await db.execute({
      sql: 'SELECT * FROM company_profile LIMIT 1',
      args: []
    });

    if (result.rows.length === 0) {
      return NextResponse.json({ company: null });
    }

    return NextResponse.json({ company: result.rows[0] });
  } catch (error) {
    console.error('Error fetching company profile:', error);
    return NextResponse.json({ error: 'Failed to fetch company profile' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request);
  if (!access.ok) return access.response;
  try {
    const data = await request.json();
    
    const {
      company_name,
      legal_name,
      ruc,
      logo_url,
      address,
      phone,
      fax,
      email,
      website,
      admin_name,
      admin_title,
      admin_signature_url,
      report_header,
      report_footer,
      disclaimer_text
    } = data;

    const id = 'company-1';

    await db.execute({
      sql: `
        INSERT OR REPLACE INTO company_profile (
          id, company_name, legal_name, ruc, logo_url, address, phone, fax, email, website,
          admin_name, admin_title, admin_signature_url, report_header, report_footer, disclaimer_text
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        id,
        company_name,
        legal_name || null,
        ruc || null,
        logo_url || null,
        address || null,
        phone || null,
        fax || null,
        email || null,
        website || null,
        admin_name || null,
        admin_title || null,
        admin_signature_url || null,
        report_header || null,
        report_footer || null,
        disclaimer_text || null
      ]
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error('Error saving company profile:', error);
    return NextResponse.json({ error: 'Failed to save company profile' }, { status: 500 });
  }
}
