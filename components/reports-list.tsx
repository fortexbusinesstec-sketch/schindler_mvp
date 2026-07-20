'use client';

import { useState, useEffect } from 'react';
import { FileText, Search, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader, PageSection, CardContainer } from '@/components/ui/page-container';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

interface WorkOrder {
  id: string;
  work_order_type: string;
  client_name: string;
  cost_center_name: string;
  equipment_code: string;
  equipment_type: string;
  technician_name: string;
  technician_sap_id: string;
  visit_date_time: string;
  completed_at: string;
  created_at: string;
  emergency_type: string;
  corrective_justification: string;
  sap_order_id: string;
}

interface Report {
  id: string;
  work_order_id: string;
  title: string;
  created_at: string;
}

export default function ReportsList({ workOrders: initial }: { workOrders: WorkOrder[] }) {
  const [workOrders] = useState<WorkOrder[]>(initial);
  const [reports, setReports] = useState<Report[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWO, setSelectedWO] = useState<WorkOrder | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [reportNotes, setReportNotes] = useState('');

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      const resp = await fetch('/api/reports');
      if (resp.ok) {
        const data = await resp.json();
        setReports(data);
      }
    } catch {}
  };

  const filtered = workOrders.filter(wo =>
    wo.client_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    wo.equipment_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    wo.technician_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getTypeBadge = (type: string) => {
    if (type === 'EMERGENCY') return <Badge variant="destructive">Emergencia</Badge>;
    if (type === 'CORRECTIVE') return <Badge variant="outline" className="bg-blue-50 text-blue-600 border-blue-200">Correctiva</Badge>;
    return <Badge variant="outline">{type}</Badge>;
  };

  const hasExistingReport = (woId: string) => {
    return reports.some(r => r.work_order_id === woId);
  };

  const handleCreateReport = async () => {
    if (!selectedWO || !reportTitle.trim()) {
      toast.error('Por favor ingresa el título del informe');
      return;
    }

    try {
      const resp = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          work_order_id: selectedWO.id,
          title: reportTitle,
          notes: reportNotes,
        }),
      });

      if (resp.ok) {
        toast.success('Informe creado exitosamente');
        setReportModalOpen(false);
        setReportTitle('');
        setReportNotes('');
        setSelectedWO(null);
        fetchReports();
      } else {
        toast.error('Error al crear el informe');
      }
    } catch {
      toast.error('Error al crear el informe');
    }
  };

  return (
    <>
      <PageHeader
        title="Informes"
        subtitle="Órdenes de trabajo completadas"
      />

      <PageSection>
        <CardContainer>
          <div className="p-4 border-b border-slate-100 flex items-center gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por cliente, equipo o técnico..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <span className="text-sm text-slate-500">{filtered.length} resultado(s)</span>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Centro de Costo</TableHead>
                  <TableHead>Equipo</TableHead>
                  <TableHead>Técnico</TableHead>
                  <TableHead>Fecha Visita</TableHead>
                  <TableHead>Completada el</TableHead>
                  <TableHead className="text-right">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-slate-400">
                      {searchTerm ? 'No se encontraron resultados' : 'No hay órdenes completadas'}
                    </TableCell>
                  </TableRow>
                ) : filtered.map((wo) => (
                  <TableRow key={wo.id}>
                    <TableCell>{getTypeBadge(wo.work_order_type)}</TableCell>
                    <TableCell className="font-medium">{wo.client_name}</TableCell>
                    <TableCell>{wo.cost_center_name}</TableCell>
                    <TableCell>{wo.equipment_code}</TableCell>
                    <TableCell>{wo.technician_name}</TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {wo.visit_date_time ? new Date(wo.visit_date_time).toLocaleDateString('es-UV', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-'}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {wo.completed_at ? new Date(wo.completed_at).toLocaleDateString('es-UV', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}
                    </TableCell>
                    <TableCell className="text-right">
                      {hasExistingReport(wo.id) ? (
                        <Button variant="ghost" size="sm" className="hover:bg-slate-100" disabled>
                          Informe creado
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="hover:bg-green-50"
                          onClick={() => {
                            setSelectedWO(wo);
                            setReportTitle(`Informe ${wo.work_order_type === 'EMERGENCY' ? 'Emergencia' : 'Correctiva'} - ${wo.client_name}`);
                            setReportNotes('');
                            setReportModalOpen(true);
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Crear Informe
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContainer>
      </PageSection>

      <Dialog open={reportModalOpen} onOpenChange={setReportModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="h-5 w-5 text-blue-600" />
              Nuevo Informe
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {selectedWO && (
              <div className="bg-slate-50 rounded-lg p-3 space-y-1">
                <p className="text-xs text-slate-500">Orden de trabajo</p>
                <p className="text-sm font-medium text-slate-900">{selectedWO.client_name} - {selectedWO.equipment_code}</p>
                <div className="mt-1">{getTypeBadge(selectedWO.work_order_type)}</div>
              </div>
            )}
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">Título del Informe *</Label>
              <Input placeholder="Ej: Informe de reparación..." value={reportTitle} onChange={(e) => setReportTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">Notas adicionales</Label>
              <Textarea rows={4} placeholder="Observaciones o notas para el informe..." className="resize-none" value={reportNotes} onChange={(e) => setReportNotes(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <Button variant="outline" onClick={() => setReportModalOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateReport} className="bg-blue-600 hover:bg-blue-700">Crear Informe</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
