'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { Building2, Save, User, FileText, Globe } from 'lucide-react';

interface CompanyData {
  id: string;
  company_name: string;
  legal_name: string | null;
  ruc: string | null;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  fax: string | null;
  email: string | null;
  website: string | null;
  admin_name: string | null;
  admin_title: string | null;
  admin_signature_url: string | null;
  report_header: string | null;
  report_footer: string | null;
  disclaimer_text: string | null;
}

interface CompanyFormProps {
  initialData: CompanyData | null;
}

export function CompanyForm({ initialData }: CompanyFormProps) {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    company_name: initialData?.company_name || '',
    legal_name: initialData?.legal_name || '',
    ruc: initialData?.ruc || '',
    logo_url: initialData?.logo_url || '',
    address: initialData?.address || '',
    phone: initialData?.phone || '',
    fax: initialData?.fax || '',
    email: initialData?.email || '',
    website: initialData?.website || '',
    admin_name: initialData?.admin_name || '',
    admin_title: initialData?.admin_title || '',
    admin_signature_url: initialData?.admin_signature_url || '',
    report_header: initialData?.report_header || '',
    report_footer: initialData?.report_footer || '',
    disclaimer_text: initialData?.disclaimer_text || ''
  });

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.company_name.trim()) {
      toast.error('El nombre de la compañía es requerido');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/company', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        toast.success('Información de compañía guardada');
      } else {
        toast.error('Error al guardar la información');
      }
    } catch (error) {
      console.error('Error saving company:', error);
      toast.error('Error al guardar la información');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Compañía</h1>
          <p className="text-sm text-slate-500">Configuración de información de la empresa</p>
        </div>
        <Button type="submit" disabled={loading} className="bg-slate-900 hover:bg-slate-800">
          <Save className="h-4 w-4 mr-2" />
          {loading ? 'Guardando...' : 'Guardar'}
        </Button>
      </div>

      <Separator />

      {/* Información General */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <Building2 className="h-5 w-5 text-slate-500" />
            Información General
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="company_name">Nombre de la Compañía *</Label>
              <Input
                id="company_name"
                value={formData.company_name}
                onChange={(e) => handleChange('company_name', e.target.value)}
                placeholder="Schindler Perú S.A.C."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="legal_name">Razón Social</Label>
              <Input
                id="legal_name"
                value={formData.legal_name}
                onChange={(e) => handleChange('legal_name', e.target.value)}
                placeholder="Schindler Perú Sociedad Anónima Cerrada"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="ruc">RUC</Label>
              <Input
                id="ruc"
                value={formData.ruc}
                onChange={(e) => handleChange('ruc', e.target.value)}
                placeholder="20123456789"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="logo_url">URL del Logo</Label>
              <Input
                id="logo_url"
                value={formData.logo_url}
                onChange={(e) => handleChange('logo_url', e.target.value)}
                placeholder="https://cdn.example.com/logo.png"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Contacto */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <Globe className="h-5 w-5 text-slate-500" />
            Contacto
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="address">Dirección</Label>
            <Input
              id="address"
              value={formData.address}
              onChange={(e) => handleChange('address', e.target.value)}
              placeholder="Av. Javier Prado Este 123, San Isidro, Lima"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                placeholder="+51 1 234 5678"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fax">Fax</Label>
              <Input
                id="fax"
                value={formData.fax}
                onChange={(e) => handleChange('fax', e.target.value)}
                placeholder="+51 1 234 5679"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="contacto@schindler.pe"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="website">Sitio Web</Label>
            <Input
              id="website"
              value={formData.website}
              onChange={(e) => handleChange('website', e.target.value)}
              placeholder="https://www.schindler.pe"
            />
          </div>
        </CardContent>
      </Card>

      {/* Representante Legal */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-5 w-5 text-slate-500" />
            Representante / Administrador
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="admin_name">Nombre</Label>
              <Input
                id="admin_name"
                value={formData.admin_name}
                onChange={(e) => handleChange('admin_name', e.target.value)}
                placeholder="Melvin Meza"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin_title">Cargo</Label>
              <Input
                id="admin_title"
                value={formData.admin_title}
                onChange={(e) => handleChange('admin_title', e.target.value)}
                placeholder="Gerente de Operaciones"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="admin_signature_url">URL de Firma Digital</Label>
            <Input
              id="admin_signature_url"
              value={formData.admin_signature_url}
              onChange={(e) => handleChange('admin_signature_url', e.target.value)}
              placeholder="https://cdn.example.com/signature.png"
            />
          </div>
        </CardContent>
      </Card>

      {/* Configuración de Informes */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-5 w-5 text-slate-500" />
            Configuración de Informes
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="report_header">Encabezado de Informes</Label>
            <Textarea
              id="report_header"
              value={formData.report_header}
              onChange={(e) => handleChange('report_header', e.target.value)}
              placeholder="Texto que aparece en el encabezado de los informes..."
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="report_footer">Pie de Página</Label>
            <Textarea
              id="report_footer"
              value={formData.report_footer}
              onChange={(e) => handleChange('report_footer', e.target.value)}
              placeholder="Texto que aparece en el pie de página de los informes..."
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="disclaimer_text">Nota Legal / Disclaimer</Label>
            <Textarea
              id="disclaimer_text"
              value={formData.disclaimer_text}
              onChange={(e) => handleChange('disclaimer_text', e.target.value)}
              placeholder="Todos los repuestos son originales Schindler..."
              rows={3}
            />
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
