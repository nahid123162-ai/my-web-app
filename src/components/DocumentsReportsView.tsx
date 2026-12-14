import React, { useMemo, useState } from 'react';
import { Upload, FileText, FileDown, Printer } from 'lucide-react';
import type {
  BrandingSetting,
  DocumentRecord,
  Language,
  Outlet,
  ReportRecord,
  UserProfile,
  WorkspaceData,
} from '../types';
import { filterByOutletScope, formatBDT } from '../utils/domainRules';
import { computeOutletPerformanceMetrics, getGlobalScopedOutlets } from '../utils/analytics';
import { exportTableToExcel, exportTableToPdf } from '../utils/exportReports';
import { t } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import {
  EmptyStateCard,
  EnterpriseCard,
  OutletPerformanceChart,
  StatusBadge,
} from './EnterprisePrimitives';

interface DocumentsReportsViewProps {
  lang: Language;
  user: UserProfile;
  outlets: Outlet[];
  data: WorkspaceData;
  branding: BrandingSetting;
  selectedOutletId: string;
  onUploadDocument: (payload: {
    outletId: string;
    title: string;
    category: DocumentRecord['category'];
    file: File;
  }) => Promise<void>;
  onSaveReportMeta: (
    report: Omit<ReportRecord, 'id' | 'generatedByUid' | 'generatedByName' | 'createdAt'>
  ) => Promise<void>;
}

export const DocumentsReportsView: React.FC<DocumentsReportsViewProps> = ({
  lang,
  user,
  outlets,
  data,
  branding,
  selectedOutletId,
  onUploadDocument,
  onSaveReportMeta,
}) => {
  const [tab, setTab] = useState<'reports' | 'documents'>('reports');
  const [periodType, setPeriodType] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [reportModule, setReportModule] = useState<ReportRecord['reportModule']>('summary');

  const defaultOutlet =
    user.outletId !== 'ALL' && user.outletId !== 'UNASSIGNED' ? user.outletId : outlets[0]?.id || 'ALL';

  const [docForm, setDocForm] = useState({
    outletId: defaultOutlet === 'ALL' ? outlets[0]?.id || '' : defaultOutlet,
    title: '',
    category: 'Compliance' as DocumentRecord['category'],
    file: null as File | null,
  });
  const [docError, setDocError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const scopedDocs = useMemo(
    () => filterByOutletScope(user, data.documents, selectedOutletId),
    [user, data.documents, selectedOutletId]
  );

  const scopedReports = useMemo(
    () => filterByOutletScope(user, data.reports, selectedOutletId),
    [user, data.reports, selectedOutletId]
  );

  const scopedOutlets = useMemo(
    () => getGlobalScopedOutlets(user, data, selectedOutletId),
    [user, data, selectedOutletId]
  );

  const outletAnalytics = useMemo(
    () =>
      computeOutletPerformanceMetrics(
        scopedOutlets,
        data.employees,
        data.kycRecords,
        data.remittances,
        data.atmCards
      ),
    [scopedOutlets, data.employees, data.kycRecords, data.remittances, data.atmCards]
  );

  const buildReportPayload = () => {
    const scopeId = selectedOutletId || defaultOutlet;
    if (reportModule === 'atm_cards') {
      const rows = filterByOutletScope(user, data.atmCards, selectedOutletId).map((c) => [
        c.cardRef,
        c.maskedCardRef,
        c.currentOutletId,
        c.status,
        c.customerRef || '—',
        c.receivedDate,
      ]);
      return {
        title: `${periodType.toUpperCase()} ATM Card Inventory`,
        headers: ['Card Ref', 'Masked Ref', 'Outlet', 'Status', 'Customer Ref', 'Received'],
        rows,
        scopeId,
      };
    }
    if (reportModule === 'remittance') {
      const rows = filterByOutletScope(user, data.remittances, selectedOutletId).map((r) => [
        r.remittanceRef,
        r.outletId,
        r.senderCountry,
        r.beneficiaryName,
        r.exchangeChannel,
        formatBDT(r.amountBDT),
        r.status,
      ]);
      return {
        title: `${periodType.toUpperCase()} Remittance Register`,
        headers: ['Ref', 'Outlet', 'Origin', 'Beneficiary', 'Channel', 'Amount', 'Status'],
        rows,
        scopeId,
      };
    }
    if (reportModule === 'kyc') {
      const rows = filterByOutletScope(user, data.kycRecords, selectedOutletId).map((k) => [
        k.kycRef,
        k.customerRef,
        k.customerName,
        k.outletId,
        k.documentType,
        k.verificationStatus,
      ]);
      return {
        title: `${periodType.toUpperCase()} KYC Register`,
        headers: ['KYC Ref', 'Customer Ref', 'Name', 'Outlet', 'Doc Type', 'Status'],
        rows,
        scopeId,
      };
    }
    if (reportModule === 'attendance') {
      const rows = filterByOutletScope(user, data.attendance, selectedOutletId).map((a) => [
        a.dateKey,
        a.outletId,
        a.employeeName,
        a.checkInTime,
        a.checkOutTime || '—',
        a.status,
      ]);
      return {
        title: `${periodType.toUpperCase()} Attendance Log`,
        headers: ['Date', 'Outlet', 'Employee', 'Check-In', 'Check-Out', 'Status'],
        rows,
        scopeId,
      };
    }

    const rows = scopedOutlets.map((o) => [
      o.outletCode,
      o.name,
      o.district,
      data.employees.filter((e) => e.outletId === o.id).length,
      data.kycRecords.filter((k) => k.outletId === o.id).length,
      data.atmCards.filter((c) => c.currentOutletId === o.id).length,
      formatBDT(data.remittances.filter((r) => r.outletId === o.id).reduce((s, r) => s + r.amountBDT, 0)),
    ]);

    return {
      title: `${periodType.toUpperCase()} Outlet Operations Summary`,
      headers: ['Code', 'Outlet Name', 'District', 'Staff', 'KYC', 'ATM Cards', 'Remittance'],
      rows,
      scopeId,
    };
  };

  const activeLogoUrl = branding.logoMode === 'none' ? '' : branding.authorizedLogoUrl;
  const livePreviewPayload = useMemo(buildReportPayload, [
    user,
    data,
    scopedOutlets,
    selectedOutletId,
    defaultOutlet,
    periodType,
    reportModule,
  ]);

  const handleExport = async (format: 'pdf' | 'excel') => {
    const payload = buildReportPayload();
    if (format === 'pdf') {
      await exportTableToPdf({
        title: payload.title,
        subtitle: `Outlet Scope: ${payload.scopeId} · Period: ${periodType}`,
        headers: payload.headers,
        rows: payload.rows,
        fileName: `dbbl-agent-${reportModule}-${periodType}.pdf`,
        logoUrl: activeLogoUrl,
      });
    } else {
      exportTableToExcel({
        sheetName: reportModule,
        headers: payload.headers,
        rows: payload.rows,
        fileName: `dbbl-agent-${reportModule}-${periodType}.xlsx`,
      });
    }
    await onSaveReportMeta({
      outletId: payload.scopeId === 'ALL' ? outlets[0]?.id || 'ALL' : payload.scopeId,
      title: `${payload.title} (${format.toUpperCase()})`,
      periodType,
      reportModule,
      dateRangeLabel: new Date().toISOString().slice(0, 10),
      totalRecords: payload.rows.length,
    });
  };

  const handleDocUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docForm.outletId || !docForm.title.trim() || !docForm.file) {
      setDocError('Select outlet, document title, and a valid PDF/image/spreadsheet file.');
      return;
    }
    if (docForm.file.size > 10 * 1024 * 1024) {
      setDocError('File size must be under 10 MB.');
      return;
    }
    setUploading(true);
    setDocError(null);
    try {
      await onUploadDocument({
        outletId: docForm.outletId,
        title: docForm.title.trim(),
        category: docForm.category,
        file: docForm.file,
      });
      setDocForm((prev) => ({ ...prev, title: '', file: null }));
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <EnterpriseCard className="p-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              tab === 'reports' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'en' ? 'Daily / Weekly / Monthly Reports' : 'রিপোর্ট ও এক্সপোর্ট'}
          </button>
          <button
            type="button"
            onClick={() => setTab('documents')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              tab === 'documents' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'en' ? 'Secure Document Vault' : 'ডকুমেন্ট ভল্ট'}
          </button>
        </div>
        <span className="text-xs text-slate-500 font-mono-tabular">
          {scopedReports.length} exported · {scopedDocs.length} stored files
        </span>
      </EnterpriseCard>

      {tab === 'reports' ? (
        <div className="space-y-5">
          {/* Interactive Report Controls + Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 print:hidden">
            <EnterpriseCard className="lg:col-span-7 p-5 space-y-4">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                  Generate & Export Operational Reports
                </h2>
                <p className="text-xs text-slate-500">
                  Export executive PDF statements with official branding, Excel workbooks, or direct print sheets.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label htmlFor="rpt-period" className="block font-semibold text-slate-700 mb-1">
                    Report Cadence
                  </label>
                  <select
                    id="rpt-period"
                    value={periodType}
                    onChange={(e) => setPeriodType(e.target.value as 'daily' | 'weekly' | 'monthly')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="daily">Daily Report</option>
                    <option value="weekly">Weekly Report</option>
                    <option value="monthly">Monthly Report</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rpt-module" className="block font-semibold text-slate-700 mb-1">
                    Module Dataset
                  </label>
                  <select
                    id="rpt-module"
                    value={reportModule}
                    onChange={(e) => setReportModule(e.target.value as ReportRecord['reportModule'])}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="summary">Outlet Operations Summary</option>
                    <option value="atm_cards">ATM Card Inventory</option>
                    <option value="remittance">Remittance Register</option>
                    <option value="kyc">KYC Verification Register</option>
                    <option value="attendance">Attendance Register</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => handleExport('pdf')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#003B70] hover:bg-[#00284d] text-white font-semibold rounded-lg whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{t(lang, 'exportPdf')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('excel')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold rounded-lg whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{t(lang, 'exportExcel')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 border border-slate-300 hover:bg-slate-50 text-[#003B70] font-semibold rounded-lg whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Layout</span>
                </button>
              </div>
            </EnterpriseCard>

            <EnterpriseCard className="lg:col-span-5 p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">Outlet Comparison Visual</h3>
              <OutletPerformanceChart metrics={outletAnalytics} />
            </EnterpriseCard>
          </div>

          {/* Executive Printable Report Sheet */}
          <EnterpriseCard className="p-5 sm:p-7 space-y-5 print:border-0 print:shadow-none print:p-0">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-[#003B70]">
              <div className="flex items-center gap-4 min-w-0">
                <BrandMark branding={branding} size="lg" surface="light" />
                <div className="min-w-0">
                  <div className="font-display text-base font-extrabold text-[#003B70]">
                    {t(lang, 'brandName')}
                  </div>
                  <div className="text-sm font-bold text-slate-900">{livePreviewPayload.title}</div>
                  <div className="text-[11px] text-slate-500">{branding.tagline || t(lang, 'tagline')}</div>
                </div>
              </div>
              <div className="text-xs text-slate-600 sm:text-right font-mono-tabular space-y-0.5">
                <div>Scope: {livePreviewPayload.scopeId}</div>
                <div>Period: {periodType.toUpperCase()}</div>
                <div>
                  Records: {livePreviewPayload.rows.length} · Printed {new Date().toLocaleDateString()}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    {livePreviewPayload.headers.map((h) => (
                      <th key={h} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {livePreviewPayload.rows.length === 0 ? (
                    <tr>
                      <td colSpan={livePreviewPayload.headers.length} className="py-8 text-center text-slate-500">
                        No records match this scope.
                      </td>
                    </tr>
                  ) : (
                    livePreviewPayload.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="py-2.5 px-3 text-slate-800">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </EnterpriseCard>

          <EnterpriseCard className="overflow-hidden print:hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-display font-bold text-slate-900">
              Recent Generated Reports Log
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Report Title</th>
                    <th className="py-2.5 px-3 font-semibold">Period</th>
                    <th className="py-2.5 px-3 font-semibold">Outlet</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Rows</th>
                    <th className="py-2.5 px-4 font-semibold">Generated By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedReports.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        Export a PDF or Excel report above to log it in Firestore.
                      </td>
                    </tr>
                  ) : (
                    scopedReports.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{r.title}</td>
                        <td className="py-2.5 px-3 capitalize text-slate-600">{r.periodType}</td>
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-700">{r.outletId}</td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular">{r.totalRecords}</td>
                        <td className="py-2.5 px-4 text-slate-600">{r.generatedByName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </EnterpriseCard>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <EnterpriseCard className="lg:col-span-4 p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#003B70]" />
              <span>Upload Secure Document</span>
            </h2>
            {docError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">{docError}</div>
            )}
            <form onSubmit={handleDocUpload} className="space-y-3 text-xs">
              <div>
                <label htmlFor="doc-outlet" className="block font-semibold text-slate-700 mb-1">
                  Outlet
                </label>
                <select
                  id="doc-outlet"
                  disabled={user.role !== 'super_admin'}
                  value={docForm.outletId}
                  onChange={(e) => setDocForm({ ...docForm, outletId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                >
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.outletCode} · {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="doc-title" className="block font-semibold text-slate-700 mb-1">
                  Document Title *
                </label>
                <input
                  id="doc-title"
                  type="text"
                  required
                  value={docForm.title}
                  onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="doc-cat" className="block font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <select
                  id="doc-cat"
                  value={docForm.category}
                  onChange={(e) => setDocForm({ ...docForm, category: e.target.value as DocumentRecord['category'] })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="KYC">KYC</option>
                  <option value="Compliance">Compliance</option>
                  <option value="Agreement">Agreement</option>
                  <option value="Audit">Audit</option>
                  <option value="Remittance">Remittance</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="doc-file" className="block font-semibold text-slate-700 mb-1">
                  Select File (PDF, PNG, JPG, XLSX &le; 10MB) *
                </label>
                <input
                  id="doc-file"
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp,.xlsx,.xls"
                  required
                  onChange={(e) => setDocForm({ ...docForm, file: e.target.files?.[0] || null })}
                  className="w-full text-xs text-slate-600"
                />
              </div>
              <button
                type="submit"
                disabled={uploading}
                className="w-full py-2.5 bg-[#003B70] hover:bg-[#00284d] text-white font-semibold rounded-lg disabled:opacity-60 min-h-[40px]"
              >
                {uploading ? 'Uploading...' : 'Upload to Storage'}
              </button>
            </form>
          </EnterpriseCard>

          <EnterpriseCard className="lg:col-span-8 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#003B70]" />
              <h2 className="font-display text-sm font-bold text-slate-900">Outlet Documents</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Document</th>
                    <th className="py-3 px-3 font-semibold">Category</th>
                    <th className="py-3 px-3 font-semibold">Outlet</th>
                    <th className="py-3 px-3 font-semibold">Uploaded By</th>
                    <th className="py-3 px-4 font-semibold text-right">File</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedDocs.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyStateCard title="No Documents" description={t(lang, 'emptyState')} />
                      </td>
                    </tr>
                  ) : (
                    scopedDocs.map((docItem) => (
                      <tr key={docItem.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{docItem.title}</div>
                          <div className="text-[11px] text-slate-500">{docItem.fileName}</div>
                        </td>
                        <td className="py-3.5 px-3">
                          <StatusBadge label={docItem.category} tone="navy" />
                        </td>
                        <td className="py-3.5 px-3 font-mono-tabular text-slate-700">{docItem.outletId}</td>
                        <td className="py-3.5 px-3 text-slate-600">{docItem.uploadedByName}</td>
                        <td className="py-3.5 px-4 text-right">
                          {docItem.downloadUrl ? (
                            <a
                              href={docItem.downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#003B70] font-semibold hover:underline"
                            >
                              Download
                            </a>
                          ) : (
                            <span className="text-slate-400">Preview</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </EnterpriseCard>
        </div>
      )}
    </div>
  );
};
