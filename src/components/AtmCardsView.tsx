import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ArrowLeftRight,
  CheckCircle2,
  History,
  FileDown,
  Truck,
  X,
  Ban,
  Printer,
  ShieldCheck,
  CreditCard,
} from 'lucide-react';
import type {
  AtmCard,
  AtmCardDelivery,
  AtmCardMovement,
  AtmCardStatus,
  AtmCardTransfer,
  BrandingSetting,
  Language,
  Outlet,
  UserProfile,
} from '../types';
import {
  canAccessOutletRecord,
  containsSensitiveBankingSecret,
  filterByOutletScope,
  formatAndValidateMaskedCardRef,
  isGlobalRole,
  isOutletAdminRole,
  sanitizeCode,
  validateCardDelivery,
  validateCardTransferConfirmation,
  validateCardTransferInitiation,
} from '../utils/domainRules';
import { computeCardInventorySummaryExtended } from '../utils/analytics';
import { exportTableToExcel, exportTableToPdf } from '../utils/exportReports';
import { t } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import {
  EmptyStateCard,
  EnterpriseCard,
  ModalDialog,
  StatusBadge,
  getStatusTone,
} from './EnterprisePrimitives';

interface AtmCardsViewProps {
  lang: Language;
  user: UserProfile;
  outlets: Outlet[];
  cards: AtmCard[];
  transfers: AtmCardTransfer[];
  deliveries: AtmCardDelivery[];
  movements: AtmCardMovement[];
  branding: BrandingSetting;
  selectedOutletId: string;
  onReceiveCard: (
    card: Omit<AtmCard, 'id' | 'lastUpdatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateCard: (
    card: AtmCard,
    updates: {
      status: AtmCardStatus;
      customerRef: string;
      customerName: string;
      responsibleEmployee: string;
      remarks: string;
    }
  ) => Promise<void>;
  onInitiateTransfer: (card: AtmCard, toOutletId: string, remarks: string) => Promise<void>;
  onConfirmTransfer: (transfer: AtmCardTransfer, remarks: string) => Promise<void>;
  onCancelTransfer: (transfer: AtmCardTransfer, reason: string) => Promise<void>;
  onDeliverCard: (
    card: AtmCard,
    payload: {
      customerRef: string;
      customerName: string;
      recipientSignatureName: string;
      remarks: string;
    }
  ) => Promise<void>;
}

export const AtmCardsView: React.FC<AtmCardsViewProps> = ({
  lang,
  user,
  outlets,
  cards,
  transfers,
  deliveries,
  movements,
  branding,
  selectedOutletId,
  onReceiveCard,
  onUpdateCard,
  onInitiateTransfer,
  onConfirmTransfer,
  onCancelTransfer,
  onDeliverCard,
}) => {
  const [subTab, setSubTab] = useState<'inventory' | 'transfers' | 'deliveries' | 'reports'>('inventory');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AtmCardStatus>('all');

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [editCard, setEditCard] = useState<AtmCard | null>(null);
  const [transferCard, setTransferCard] = useState<AtmCard | null>(null);
  const [deliverCard, setDeliverCard] = useState<AtmCard | null>(null);
  const [historyCard, setHistoryCard] = useState<AtmCard | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const defaultOutlet =
    user.outletId !== 'ALL' && user.outletId !== 'UNASSIGNED' ? user.outletId : outlets[0]?.id || '';

  const [receiveForm, setReceiveForm] = useState({
    cardRef: `CARD-${Date.now().toString().slice(-6)}`,
    last4OrMasked: '',
    currentOutletId: defaultOutlet,
    receivedDate: new Date().toISOString().slice(0, 10),
    responsibleEmployee: user.displayName,
    remarks: '',
  });

  const [editForm, setEditForm] = useState({
    status: 'assigned' as AtmCardStatus,
    customerRef: '',
    customerName: '',
    responsibleEmployee: '',
    remarks: '',
  });

  const [transferForm, setTransferForm] = useState({
    toOutletId: '',
    remarks: '',
  });

  const [deliverForm, setDeliverForm] = useState({
    customerRef: '',
    customerName: '',
    recipientSignatureName: '',
    remarks: '',
  });

  const scopedAllCards = useMemo(
    () => filterByOutletScope(user, cards, selectedOutletId),
    [user, cards, selectedOutletId]
  );

  const scopedCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedAllCards.filter((c) => {
      const okStatus = statusFilter === 'all' || c.status === statusFilter;
      const okSearch =
        !q ||
        `${c.cardRef} ${c.maskedCardRef} ${c.customerRef || ''} ${c.customerName || ''} ${c.currentOutletId} ${c.previousOutletId || ''}`
          .toLowerCase()
          .includes(q);
      return okStatus && okSearch;
    });
  }, [scopedAllCards, search, statusFilter]);

  const scopedTransfers = useMemo(() => {
    return transfers.filter((tr) => {
      if (isGlobalRole(user.role)) {
        if (selectedOutletId && selectedOutletId !== 'ALL') {
          return tr.fromOutletId === selectedOutletId || tr.toOutletId === selectedOutletId;
        }
        return true;
      }
      return tr.fromOutletId === user.outletId || tr.toOutletId === user.outletId;
    });
  }, [transfers, user, selectedOutletId]);

  const breakdown = useMemo(
    () => computeCardInventorySummaryExtended(scopedAllCards, scopedTransfers),
    [scopedAllCards, scopedTransfers]
  );

  const scopedDeliveries = useMemo(
    () => filterByOutletScope(user, deliveries, selectedOutletId),
    [user, deliveries, selectedOutletId]
  );

  const pendingConfirmCount = useMemo(
    () =>
      scopedTransfers.filter(
        (tr) =>
          tr.status === 'pending_confirmation' &&
          (user.role === 'super_admin' || tr.toOutletId === user.outletId)
      ).length,
    [scopedTransfers, user]
  );

  const outletName = (id: string) => outlets.find((o) => o.id === id)?.name || id;

  const historyData = useMemo(() => {
    if (!historyCard) return { movements: [], transfers: [], delivery: null as AtmCardDelivery | null };
    return {
      movements: movements.filter((m) => m.cardId === historyCard.id),
      transfers: transfers.filter((tr) => tr.cardId === historyCard.id),
      delivery: deliveries.find((d) => d.cardId === historyCard.id) || null,
    };
  }, [historyCard, movements, transfers, deliveries]);

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cardRef = sanitizeCode(receiveForm.cardRef);
    const maskedCheck = formatAndValidateMaskedCardRef(receiveForm.last4OrMasked);
    if (!maskedCheck.valid) {
      setActionError(maskedCheck.error || 'Invalid masked card reference.');
      return;
    }
    if (containsSensitiveBankingSecret(receiveForm.remarks)) {
      setActionError('Security Policy: Never enter card PAN, PIN, or CVV in remarks.');
      return;
    }
    if (cardRef.length < 4 || !receiveForm.currentOutletId) {
      setActionError('Valid Card Reference ID and receiving outlet are required.');
      return;
    }

    setSubmitting(true);
    setActionError(null);
    try {
      await onReceiveCard({
        cardRef,
        maskedCardRef: maskedCheck.masked,
        customerRef: '',
        customerName: '',
        currentOutletId: receiveForm.currentOutletId,
        previousOutletId: '',
        pendingTransferId: '',
        receivedDate: receiveForm.receivedDate,
        status: 'in_stock',
        responsibleEmployee: receiveForm.responsibleEmployee.trim() || user.displayName,
        remarks: receiveForm.remarks.trim(),
      });
      setReceiveOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to receive card.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCard) return;
    if (containsSensitiveBankingSecret(editForm.remarks)) {
      setActionError('Security Policy: Never store full card numbers, PINs, or CVVs.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await onUpdateCard(editCard, editForm);
      setEditCard(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferCard) return;
    const validation = validateCardTransferInitiation(
      transferCard,
      transferCard.currentOutletId,
      transferForm.toOutletId,
      user,
      transfers
    );
    if (!validation.ok) {
      setActionError(validation.error || 'Invalid transfer.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await onInitiateTransfer(transferCard, transferForm.toOutletId, transferForm.remarks.trim());
      setTransferCard(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Transfer initiation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeliverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverCard) return;
    const validation = validateCardDelivery(
      deliverCard,
      deliverCard.currentOutletId,
      deliverForm.customerRef,
      deliverForm.customerName,
      deliverForm.recipientSignatureName,
      user
    );
    if (!validation.ok) {
      setActionError(validation.error || 'Invalid delivery payload.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await onDeliverCard(deliverCard, {
        customerRef: sanitizeCode(deliverForm.customerRef),
        customerName: deliverForm.customerName.trim(),
        recipientSignatureName: deliverForm.recipientSignatureName.trim(),
        remarks: deliverForm.remarks.trim(),
      });
      setDeliverCard(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Card delivery failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeLogoUrl = branding.logoMode === 'none' ? '' : branding.authorizedLogoUrl;

  const exportInventoryReport = async (format: 'pdf' | 'excel') => {
    const headers = ['Card Ref', 'Masked Ref', 'Current Outlet', 'Previous Outlet', 'Status', 'Customer Ref', 'Customer Name', 'Received Date', 'Responsible'];
    const rows = scopedCards.map((c) => [
      c.cardRef,
      c.maskedCardRef,
      c.currentOutletId,
      c.previousOutletId || '—',
      c.status,
      c.customerRef || '—',
      c.customerName || '—',
      c.receivedDate,
      c.responsibleEmployee,
    ]);
    if (format === 'pdf') {
      await exportTableToPdf({
        title: 'ATM Card Inventory Report',
        subtitle: `Scope: ${selectedOutletId} · Total Cards: ${scopedCards.length}`,
        headers,
        rows,
        fileName: 'atm-card-inventory.pdf',
        logoUrl: activeLogoUrl,
      });
    } else {
      exportTableToExcel({
        sheetName: 'ATM Inventory',
        headers,
        rows,
        fileName: 'atm-card-inventory.xlsx',
      });
    }
  };

  const exportPendingDeliveryReport = async (format: 'pdf' | 'excel') => {
    const pending = scopedCards.filter((c) => c.status === 'assigned' || c.status === 'ready_for_delivery');
    const headers = ['Card Ref', 'Masked Ref', 'Outlet', 'Status', 'Customer Ref', 'Customer Name', 'Responsible'];
    const rows = pending.map((c) => [
      c.cardRef,
      c.maskedCardRef,
      c.currentOutletId,
      c.status,
      c.customerRef || '—',
      c.customerName || '—',
      c.responsibleEmployee,
    ]);
    if (format === 'pdf') {
      await exportTableToPdf({
        title: 'Pending ATM Card Delivery Report',
        subtitle: `Pending Cards: ${pending.length}`,
        headers,
        rows,
        fileName: 'pending-card-deliveries.pdf',
        logoUrl: activeLogoUrl,
      });
    } else {
      exportTableToExcel({
        sheetName: 'Pending Deliveries',
        headers,
        rows,
        fileName: 'pending-card-deliveries.xlsx',
      });
    }
  };

  const exportTransferReport = async (format: 'pdf' | 'excel') => {
    const headers = ['Transfer Ref', 'Card Ref', 'From Outlet', 'To Outlet', 'Sender', 'Receiver', 'Date', 'Status'];
    const rows = scopedTransfers.map((tr) => [
      tr.transferRef,
      tr.cardRef,
      tr.fromOutletId,
      tr.toOutletId,
      tr.senderName,
      tr.receiverName || 'Awaiting',
      tr.transferDate,
      tr.status,
    ]);
    if (format === 'pdf') {
      await exportTableToPdf({
        title: 'ATM Card Transfer Report',
        subtitle: `Transfers: ${scopedTransfers.length}`,
        headers,
        rows,
        fileName: 'atm-card-transfers.pdf',
        logoUrl: activeLogoUrl,
      });
    } else {
      exportTableToExcel({
        sheetName: 'Card Transfers',
        headers,
        rows,
        fileName: 'atm-card-transfers.xlsx',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Executive ATM Card Inventory Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Total Cards', value: breakdown.totalReceived, tone: 'text-slate-900', filter: 'all' as const },
          { label: 'Available (Stock)', value: breakdown.available, tone: 'text-[#0A58CA]', filter: 'in_stock' as const },
          { label: 'Assigned', value: breakdown.assigned, tone: 'text-[#003B70]', filter: 'assigned' as const },
          { label: 'Pending Delivery', value: breakdown.pendingDelivery, tone: 'text-amber-700', filter: 'ready_for_delivery' as const },
          { label: 'Delivered', value: breakdown.delivered, tone: 'text-emerald-700', filter: 'delivered' as const },
          { label: 'Transferred', value: breakdown.transferredTotal, tone: 'text-[#003B70]', filter: 'pending_transfer' as const },
          { label: 'Returned / Issue', value: breakdown.returned + breakdown.damaged + breakdown.lost, tone: 'text-[#E31E24]', filter: 'returned' as const },
        ].map((stat) => (
          <button
            key={stat.label}
            type="button"
            onClick={() => {
              setSubTab('inventory');
              setStatusFilter(stat.filter);
            }}
            className={`text-left bg-white border rounded-xl p-3.5 transition-colors hover:border-[#003B70]/40 ${
              statusFilter === stat.filter && subTab === 'inventory'
                ? 'border-[#003B70] ring-1 ring-[#003B70]/15'
                : 'border-slate-200/90'
            }`}
          >
            <div className="text-[11px] font-semibold text-slate-500 truncate">{stat.label}</div>
            <div className={`text-2xl font-bold font-mono-tabular mt-1 ${stat.tone}`}>{stat.value}</div>
          </button>
        ))}
      </section>

      {/* Toolbar */}
      <EnterpriseCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0 w-full xl:w-auto">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setSubTab('inventory')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                subTab === 'inventory' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
              }`}
            >
              Inventory
            </button>
            <button
              type="button"
              onClick={() => setSubTab('transfers')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                subTab === 'transfers' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
              }`}
            >
              <span>Transfers</span>
              {pendingConfirmCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] rounded bg-[#E31E24] text-white font-mono-tabular">
                  {pendingConfirmCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('deliveries')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                subTab === 'deliveries' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
              }`}
            >
              Delivery Register
            </button>
            <button
              type="button"
              onClick={() => setSubTab('reports')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                subTab === 'reports' ? 'bg-white text-[#003B70] shadow-xs' : 'text-slate-600'
              }`}
            >
              Card Reports
            </button>
          </div>

          {subTab === 'inventory' && (
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto min-w-0">
              <div className="relative w-full sm:w-56 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Card ref, masked, customer, outlet..."
                  className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-[#003B70]"
                />
              </div>
              <select
                aria-label="Filter card status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | AtmCardStatus)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white w-full sm:w-auto"
              >
                <option value="all">All Statuses</option>
                <option value="in_stock">In Stock</option>
                <option value="assigned">Assigned</option>
                <option value="ready_for_delivery">Ready for Delivery</option>
                <option value="pending_transfer">Pending Transfer</option>
                <option value="delivered">Delivered</option>
                <option value="returned">Returned</option>
                <option value="damaged">Damaged</option>
                <option value="lost">Lost</option>
              </select>
            </div>
          )}
        </div>

        {isOutletAdminRole(user.role) && (
          <button
            type="button"
            onClick={() => {
              setReceiveForm({
                cardRef: `CARD-${Date.now().toString().slice(-6)}`,
                last4OrMasked: '',
                currentOutletId: defaultOutlet,
                receivedDate: new Date().toISOString().slice(0, 10),
                responsibleEmployee: user.displayName,
                remarks: '',
              });
              setActionError(null);
              setReceiveOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#003B70] hover:bg-[#00284d] text-white text-xs font-semibold rounded-lg min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>Receive Card Stock</span>
          </button>
        )}
      </EnterpriseCard>

      {/* Sub-view 1: Card Inventory */}
      {subTab === 'inventory' && (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-[#003B70]" />
              <span>Security Policy: Masked references only (XXXX-XXXX-XXXX-1234). Full PAN/PIN/CVV never stored.</span>
            </span>
            <span className="font-mono-tabular">Showing {scopedCards.length} cards</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Card Ref & Masked</th>
                  <th className="py-3 px-3 font-semibold">Current Outlet</th>
                  <th className="py-3 px-3 font-semibold">Previous Outlet</th>
                  <th className="py-3 px-3 font-semibold">Customer</th>
                  <th className="py-3 px-3 font-semibold">Responsible</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedCards.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyStateCard
                        title="No ATM Cards Found"
                        description={t(lang, 'emptyState')}
                        icon={<CreditCard className="w-5 h-5" />}
                      />
                    </td>
                  </tr>
                ) : (
                  scopedCards.map((card) => {
                    const isLocked = card.status === 'delivered' || card.status === 'pending_transfer';
                    const canOperate = canAccessOutletRecord(user, card.currentOutletId);
                    return (
                      <tr key={card.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono-tabular font-semibold text-[#003B70]">{card.cardRef}</div>
                          <div className="font-mono-tabular text-[11px] text-slate-600">{card.maskedCardRef}</div>
                          <div className="text-[11px] text-slate-400 font-mono-tabular">Rcvd: {card.receivedDate}</div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-slate-900">{outletName(card.currentOutletId)}</div>
                          <div className="font-mono-tabular text-[11px] text-slate-500">{card.currentOutletId}</div>
                        </td>
                        <td className="py-3.5 px-3">
                          {card.previousOutletId ? (
                            <>
                              <div className="text-slate-800 font-medium">{outletName(card.previousOutletId)}</div>
                              <div className="font-mono-tabular text-[11px] text-slate-500">{card.previousOutletId}</div>
                            </>
                          ) : (
                            <span className="text-slate-400">Direct Intake</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          {card.customerName ? (
                            <>
                              <div className="font-medium text-slate-900">{card.customerName}</div>
                              <div className="font-mono-tabular text-[11px] text-slate-500">{card.customerRef}</div>
                            </>
                          ) : (
                            <span className="text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-slate-700">
                          <div className="font-medium">{card.responsibleEmployee}</div>
                          {card.remarks && (
                            <div className="text-[11px] text-slate-500 truncate max-w-[140px]">{card.remarks}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <StatusBadge
                            label={card.status.replace(/_/g, ' ')}
                            tone={getStatusTone(card.status)}
                          />
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5 min-w-[165px]">
                            <button
                              type="button"
                              onClick={() => setHistoryCard(card)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded-md hover:bg-slate-100 text-slate-700 font-medium whitespace-nowrap"
                            >
                              <History className="w-3 h-3" />
                              <span>Timeline</span>
                            </button>

                            {canOperate && !isLocked && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditForm({
                                      status: card.status,
                                      customerRef: card.customerRef || '',
                                      customerName: card.customerName || '',
                                      responsibleEmployee: card.responsibleEmployee,
                                      remarks: card.remarks || '',
                                    });
                                    setActionError(null);
                                    setEditCard(card);
                                  }}
                                  className="px-2.5 py-1 border border-slate-200 rounded-md hover:bg-slate-100 text-slate-700 font-medium whitespace-nowrap"
                                >
                                  Assign / Update
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const otherOutlet = outlets.find((o) => o.id !== card.currentOutletId)?.id || '';
                                    setTransferForm({ toOutletId: otherOutlet, remarks: '' });
                                    setActionError(null);
                                    setTransferCard(card);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-[#003B70] rounded-md font-semibold whitespace-nowrap"
                                >
                                  <ArrowLeftRight className="w-3 h-3" />
                                  <span>Transfer</span>
                                </button>
                                {card.status !== 'lost' && card.status !== 'damaged' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeliverForm({
                                        customerRef: card.customerRef || '',
                                        customerName: card.customerName || '',
                                        recipientSignatureName: card.customerName || '',
                                        remarks: '',
                                      });
                                      setActionError(null);
                                      setDeliverCard(card);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#003B70] hover:bg-[#00284d] text-white rounded-md font-semibold whitespace-nowrap"
                                  >
                                    <Truck className="w-3 h-3" />
                                    <span>Deliver</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}

      {/* Sub-view 2: Inter-Outlet Transfers */}
      {subTab === 'transfers' && (
        <EnterpriseCard className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
            Atomic custody lock: transferred cards do not enter the receiving outlet&apos;s stock until explicit receipt confirmation.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Transfer & Card Ref</th>
                  <th className="py-3 px-3 font-semibold">From → To Outlet</th>
                  <th className="py-3 px-3 font-semibold">Sender / Receiver</th>
                  <th className="py-3 px-3 font-semibold">Date & Remarks</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Confirmation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedTransfers.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyStateCard
                        title="No Inter-Outlet Transfers"
                        description="Dispatched card transfers between outlets will appear here for confirmation."
                      />
                    </td>
                  </tr>
                ) : (
                  scopedTransfers.map((tr) => {
                    const cardObj = cards.find((c) => c.id === tr.cardId);
                    const canConfirm =
                      tr.status === 'pending_confirmation' &&
                      cardObj &&
                      validateCardTransferConfirmation(tr, cardObj, user).ok;
                    const canCancel =
                      tr.status === 'pending_confirmation' &&
                      (user.role === 'super_admin' ||
                        (isOutletAdminRole(user.role) && user.outletId === tr.fromOutletId));
                    return (
                      <tr key={tr.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4">
                          <div className="font-mono-tabular font-semibold text-[#003B70]">{tr.transferRef}</div>
                          <div className="font-mono-tabular text-[11px] text-slate-600">
                            {tr.cardRef} ({tr.maskedCardRef})
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-slate-900">
                            {outletName(tr.fromOutletId)} → {outletName(tr.toOutletId)}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-slate-500">
                            {tr.fromOutletId} → {tr.toOutletId}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-slate-700">
                          <div>Sent: {tr.senderName}</div>
                          <div className="text-[11px] text-slate-500">
                            Rcvd: {tr.receiverName || 'Awaiting confirmation'}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-slate-700">
                          <div className="font-mono-tabular">{tr.transferDate}</div>
                          <div className="text-[11px] text-slate-500">{tr.remarks || '—'}</div>
                        </td>
                        <td className="py-3.5 px-3">
                          <StatusBadge
                            label={tr.status.replace(/_/g, ' ')}
                            tone={getStatusTone(tr.status)}
                          />
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          {canConfirm && (
                            <button
                              type="button"
                              onClick={() => onConfirmTransfer(tr, 'Physically received and verified in outlet vault')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Confirm Receipt</span>
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => onCancelTransfer(tr, 'Recalled by sending outlet')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 text-[#E31E24] hover:bg-red-100 rounded-md font-semibold"
                            >
                              <Ban className="w-3 h-3" />
                              <span>Cancel</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}

      {/* Sub-view 3: Card Delivery Register */}
      {subTab === 'deliveries' && (
        <EnterpriseCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Delivery Ref & Card</th>
                  <th className="py-3 px-3 font-semibold">Outlet</th>
                  <th className="py-3 px-3 font-semibold">Customer & Signature</th>
                  <th className="py-3 px-3 font-semibold">Delivered By</th>
                  <th className="py-3 px-4 font-semibold">Delivery Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedDeliveries.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyStateCard
                        title="No Deliveries Recorded"
                        description="Completed ATM card handovers with recipient acknowledgements appear here."
                      />
                    </td>
                  </tr>
                ) : (
                  scopedDeliveries.map((del) => (
                    <tr key={del.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-4">
                        <div className="font-mono-tabular font-semibold text-emerald-700">{del.deliveryRef}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-600">
                          {del.cardRef} ({del.maskedCardRef})
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono-tabular text-slate-700">{del.outletId}</td>
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {del.customerName} ({del.customerRef})
                        </div>
                        <div className="text-[11px] text-slate-500">Signed: {del.recipientSignatureName}</div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-700">{del.deliveredByName}</td>
                      <td className="py-3.5 px-4 font-mono-tabular text-slate-700">{del.deliveryDate}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </EnterpriseCard>
      )}

      {/* Sub-view 4: Outlet-wise Inventory, Pending Delivery & Transfer Reports */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <EnterpriseCard className="p-5 flex flex-wrap items-center justify-between gap-4 border-b-2 border-b-[#003B70]">
            <div className="flex items-center gap-3.5 min-w-0">
              <BrandMark branding={branding} size="md" surface="light" />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-[#003B70]">{t(lang, 'brandName')}</div>
                <div className="text-xs font-semibold text-slate-800">
                  Printable ATM Card Inventory, Pending Delivery & Transfer Reports
                </div>
                <div className="text-[11px] text-slate-500">{branding.tagline || t(lang, 'tagline')}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-[#003B70] text-xs font-semibold rounded-lg print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Summary</span>
            </button>
          </EnterpriseCard>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 print:hidden">
            <EnterpriseCard className="p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">Outlet-Wise Inventory Report</h3>
              <p className="text-xs text-slate-600">
                Complete stock status across {scopedCards.length} cards showing current holding outlet and masked card references.
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => exportInventoryReport('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#003B70] text-white text-xs font-semibold rounded-lg"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportInventoryReport('excel')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
              </div>
            </EnterpriseCard>

            <EnterpriseCard className="p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">Pending Delivery Report</h3>
              <p className="text-xs text-slate-600">
                Cards assigned or ready for customer handover ({breakdown.pendingDelivery} cards pending).
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => exportPendingDeliveryReport('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#003B70] text-white text-xs font-semibold rounded-lg"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportPendingDeliveryReport('excel')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
              </div>
            </EnterpriseCard>

            <EnterpriseCard className="p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">Inter-Outlet Transfer Report</h3>
              <p className="text-xs text-slate-600">
                Audit trail of {scopedTransfers.length} inter-outlet dispatches, confirmations, and pending receipts.
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => exportTransferReport('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#003B70] text-white text-xs font-semibold rounded-lg"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportTransferReport('excel')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
              </div>
            </EnterpriseCard>
          </div>

          <EnterpriseCard className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-display text-xs font-bold text-slate-900">
              Outlet-Wise ATM Card Summary ({scopedCards.length} cards)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Card Ref</th>
                    <th className="py-2.5 px-3 font-semibold">Masked Ref</th>
                    <th className="py-2.5 px-3 font-semibold">Holding Outlet</th>
                    <th className="py-2.5 px-3 font-semibold">Customer Ref</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedCards.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 px-4 font-mono-tabular font-semibold text-[#003B70]">{c.cardRef}</td>
                      <td className="py-2 px-3 font-mono-tabular">{c.maskedCardRef}</td>
                      <td className="py-2 px-3">
                        {outletName(c.currentOutletId)} ({c.currentOutletId})
                      </td>
                      <td className="py-2 px-3 font-mono-tabular">{c.customerRef || '—'}</td>
                      <td className="py-2 px-4 capitalize">{c.status.replace(/_/g, ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </EnterpriseCard>
        </div>
      )}

      {/* Receive Card Stock Modal */}
      <ModalDialog
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        title="Receive ATM Card Into Outlet Stock"
        subtitle="Masked last-4 digits only. Full card numbers, PINs, and CVVs are strictly prohibited."
      >
        {actionError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">
            {actionError}
          </div>
        )}
        <form onSubmit={handleReceiveSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="card-ref" className="block font-semibold text-slate-700 mb-1">
                Unique Card Reference *
              </label>
              <input
                id="card-ref"
                type="text"
                required
                value={receiveForm.cardRef}
                onChange={(e) => setReceiveForm({ ...receiveForm, cardRef: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="card-masked" className="block font-semibold text-slate-700 mb-1">
                Last 4 Digits (or XXXX-XXXX-XXXX-1234) *
              </label>
              <input
                id="card-masked"
                type="text"
                required
                value={receiveForm.last4OrMasked}
                onChange={(e) => setReceiveForm({ ...receiveForm, last4OrMasked: e.target.value })}
                placeholder="4821"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="card-outlet" className="block font-semibold text-slate-700 mb-1">
                Holding Outlet *
              </label>
              <select
                id="card-outlet"
                disabled={user.role !== 'super_admin'}
                value={receiveForm.currentOutletId}
                onChange={(e) => setReceiveForm({ ...receiveForm, currentOutletId: e.target.value })}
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
              <label htmlFor="card-date" className="block font-semibold text-slate-700 mb-1">
                Received Date *
              </label>
              <input
                id="card-date"
                type="date"
                required
                value={receiveForm.receivedDate}
                onChange={(e) => setReceiveForm({ ...receiveForm, receivedDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label htmlFor="card-remarks" className="block font-semibold text-slate-700 mb-1">
              Remarks (Never enter PAN/PIN/CVV)
            </label>
            <input
              id="card-remarks"
              type="text"
              value={receiveForm.remarks}
              onChange={(e) => setReceiveForm({ ...receiveForm, remarks: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setReceiveOpen(false)}
              className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-[#003B70] text-white rounded-lg font-semibold"
            >
              {submitting ? 'Saving...' : 'Receive Into Stock'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Edit / Assign Modal */}
      <ModalDialog
        open={Boolean(editCard)}
        onClose={() => setEditCard(null)}
        title={editCard ? `Update Card · ${editCard.cardRef}` : 'Update Card'}
        subtitle={editCard ? `${editCard.maskedCardRef} · ${outletName(editCard.currentOutletId)}` : undefined}
      >
        {actionError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">
            {actionError}
          </div>
        )}
        <form onSubmit={handleEditSubmit} className="space-y-3.5 text-xs">
          <div>
            <label htmlFor="edit-card-status" className="block font-semibold text-slate-700 mb-1">
              Status
            </label>
            <select
              id="edit-card-status"
              value={editForm.status}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value as AtmCardStatus })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="in_stock">In Stock</option>
              <option value="assigned">Assigned to Customer</option>
              <option value="ready_for_delivery">Ready for Delivery</option>
              <option value="returned">Returned</option>
              <option value="damaged">Damaged</option>
              <option value="lost">Lost</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-cus-ref" className="block font-semibold text-slate-700 mb-1">
                Customer Reference
              </label>
              <input
                id="edit-cus-ref"
                type="text"
                value={editForm.customerRef}
                onChange={(e) => setEditForm({ ...editForm, customerRef: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="edit-cus-name" className="block font-semibold text-slate-700 mb-1">
                Customer Name
              </label>
              <input
                id="edit-cus-name"
                type="text"
                value={editForm.customerName}
                onChange={(e) => setEditForm({ ...editForm, customerName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label htmlFor="edit-resp" className="block font-semibold text-slate-700 mb-1">
              Responsible Employee
            </label>
            <input
              id="edit-resp"
              type="text"
              required
              value={editForm.responsibleEmployee}
              onChange={(e) => setEditForm({ ...editForm, responsibleEmployee: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="edit-rem" className="block font-semibold text-slate-700 mb-1">
              Remarks
            </label>
            <input
              id="edit-rem"
              type="text"
              value={editForm.remarks}
              onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEditCard(null)}
              className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700"
            >
              {t(lang, 'cancel')}
            </button>
            <button type="submit" disabled={submitting} className="px-5 py-2 bg-[#003B70] text-white rounded-lg font-semibold">
              {submitting ? 'Saving...' : t(lang, 'save')}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Initiate Transfer Modal */}
      <ModalDialog
        open={Boolean(transferCard)}
        onClose={() => setTransferCard(null)}
        title={transferCard ? `Transfer Card · ${transferCard.cardRef}` : 'Transfer ATM Card'}
        subtitle="Inter-outlet transfer requires explicit receiver confirmation before stock ownership changes."
      >
        {actionError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">
            {actionError}
          </div>
        )}
        {transferCard && (
          <form onSubmit={handleTransferSubmit} className="space-y-3.5 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              Sending Outlet: <strong>{outletName(transferCard.currentOutletId)}</strong> ({transferCard.currentOutletId})
            </div>
            <div>
              <label htmlFor="trf-to" className="block font-semibold text-slate-700 mb-1">
                Receiving Outlet *
              </label>
              <select
                id="trf-to"
                required
                value={transferForm.toOutletId}
                onChange={(e) => setTransferForm({ ...transferForm, toOutletId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select destination outlet</option>
                {outlets
                  .filter((o) => o.id !== transferCard.currentOutletId)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.outletCode} · {o.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="trf-rem" className="block font-semibold text-slate-700 mb-1">
                Dispatch Remarks / Courier Ref
              </label>
              <input
                id="trf-rem"
                type="text"
                value={transferForm.remarks}
                onChange={(e) => setTransferForm({ ...transferForm, remarks: e.target.value })}
                placeholder="Sealed pouch #..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setTransferCard(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700"
              >
                {t(lang, 'cancel')}
              </button>
              <button type="submit" disabled={submitting} className="px-5 py-2 bg-[#003B70] text-white rounded-lg font-semibold">
                {submitting ? 'Dispatching...' : 'Initiate Transfer'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Deliver Card Modal */}
      <ModalDialog
        open={Boolean(deliverCard)}
        onClose={() => setDeliverCard(null)}
        title={deliverCard ? `Complete Card Delivery · ${deliverCard.cardRef}` : 'Deliver Card'}
        subtitle="Single-delivery lock prevents duplicate customer issuance once confirmed."
      >
        {actionError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#E31E24]">
            {actionError}
          </div>
        )}
        <form onSubmit={handleDeliverSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="del-cusref" className="block font-semibold text-slate-700 mb-1">
                Customer Reference *
              </label>
              <input
                id="del-cusref"
                type="text"
                required
                value={deliverForm.customerRef}
                onChange={(e) => setDeliverForm({ ...deliverForm, customerRef: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="del-cusname" className="block font-semibold text-slate-700 mb-1">
                Customer Full Name *
              </label>
              <input
                id="del-cusname"
                type="text"
                required
                value={deliverForm.customerName}
                onChange={(e) => setDeliverForm({ ...deliverForm, customerName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label htmlFor="del-sig" className="block font-semibold text-slate-700 mb-1">
              Recipient Signature / Acknowledgement Name *
            </label>
            <input
              id="del-sig"
              type="text"
              required
              value={deliverForm.recipientSignatureName}
              onChange={(e) => setDeliverForm({ ...deliverForm, recipientSignatureName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="del-rem" className="block font-semibold text-slate-700 mb-1">
              Remarks
            </label>
            <input
              id="del-rem"
              type="text"
              value={deliverForm.remarks}
              onChange={(e) => setDeliverForm({ ...deliverForm, remarks: e.target.value })}
              placeholder="NID verified at outlet counter"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setDeliverCard(null)}
              className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-[#E31E24] hover:bg-[#c3181e] text-white rounded-lg font-semibold"
            >
              {submitting ? 'Confirming...' : 'Confirm Single Delivery'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Movement, Transfer History & Delivery Timeline Drawer */}
      {historyCard && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-[1px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Card Transfer History and Delivery Timeline"
            className="bg-white w-full max-w-lg h-full overflow-y-auto p-6 space-y-6 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="text-[11px] font-semibold text-[#003B70] uppercase tracking-wide">
                  Card Custody & Timeline
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 font-mono-tabular mt-0.5">
                  {historyCard.cardRef}
                </h2>
                <div className="font-mono-tabular text-xs text-slate-500">{historyCard.maskedCardRef}</div>
              </div>
              <button
                type="button"
                aria-label="Close history"
                onClick={() => setHistoryCard(null)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Custody Summary Card */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-slate-500 text-[11px]">Current Holding Outlet</div>
                <div className="font-semibold text-slate-900 mt-0.5">{outletName(historyCard.currentOutletId)}</div>
                <div className="font-mono-tabular text-[11px] text-[#003B70]">{historyCard.currentOutletId}</div>
              </div>
              <div>
                <div className="text-slate-500 text-[11px]">Previous Outlet</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {historyCard.previousOutletId ? outletName(historyCard.previousOutletId) : 'None (Direct Vault)'}
                </div>
                {historyCard.previousOutletId && (
                  <div className="font-mono-tabular text-[11px] text-slate-500">{historyCard.previousOutletId}</div>
                )}
              </div>
              <div>
                <div className="text-slate-500 text-[11px]">Status</div>
                <div className="mt-1">
                  <StatusBadge label={historyCard.status.replace(/_/g, ' ')} tone={getStatusTone(historyCard.status)} />
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-[11px]">Custodian</div>
                <div className="font-semibold text-slate-900 mt-0.5">{historyCard.responsibleEmployee}</div>
              </div>
            </div>

            {/* Delivery Confirmation Box (if delivered) */}
            {historyData.delivery && (
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5 text-xs">
                <div className="font-bold text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Delivery Completed · {historyData.delivery.deliveryRef}</span>
                </div>
                <div className="text-slate-700">
                  Delivered to <strong>{historyData.delivery.customerName}</strong> ({historyData.delivery.customerRef})
                </div>
                <div className="text-slate-600">
                  Recipient Sign-Off: <strong>{historyData.delivery.recipientSignatureName}</strong> · By{' '}
                  {historyData.delivery.deliveredByName}
                </div>
                <div className="font-mono-tabular text-[11px] text-emerald-700">
                  Date: {historyData.delivery.deliveryDate}
                </div>
              </div>
            )}

            {/* Transfer History */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Inter-Outlet Transfer History ({historyData.transfers.length})
              </h3>
              {historyData.transfers.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">No inter-outlet transfers for this card.</div>
              ) : (
                historyData.transfers.map((tr) => (
                  <div key={tr.id} className="p-3.5 border border-slate-200 rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular font-bold text-[#003B70]">{tr.transferRef}</span>
                      <StatusBadge label={tr.status.replace(/_/g, ' ')} tone={getStatusTone(tr.status)} />
                    </div>
                    <div className="font-medium text-slate-800">
                      {outletName(tr.fromOutletId)} → {outletName(tr.toOutletId)}
                    </div>
                    <div className="text-slate-500">
                      Sender: {tr.senderName} · Receiver: {tr.receiverName || 'Pending'}
                    </div>
                    {tr.remarks && <div className="text-slate-600">{tr.remarks}</div>}
                  </div>
                ))
              )}
            </div>

            {/* Chronological Movement Timeline */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Movement & Delivery Timeline ({historyData.movements.length})
              </h3>
              {historyData.movements.length === 0 ? (
                <div className="text-xs text-slate-500">No movement events recorded yet.</div>
              ) : (
                <ol className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
                  {historyData.movements.map((mov) => (
                    <li key={mov.id} className="relative">
                      <span
                        aria-hidden="true"
                        className={`absolute -left-5 top-1 w-3.5 h-3.5 rounded-full border-2 border-white ${
                          mov.action.includes('DELIVER')
                            ? 'bg-emerald-600'
                            : mov.action.includes('TRANSFER')
                            ? 'bg-[#E31E24]'
                            : 'bg-[#003B70]'
                        }`}
                      />
                      <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl text-xs space-y-1">
                        <div className="font-semibold text-[#003B70]">{mov.action.replace(/_/g, ' ')}</div>
                        <div className="text-slate-600">
                          Outlet: <span className="font-mono-tabular font-medium">{mov.outletId}</span> · By {mov.actorName}
                        </div>
                        {mov.remarks && <div className="text-slate-500">{mov.remarks}</div>}
                        {mov.createdAt && (
                          <div className="text-[11px] font-mono-tabular text-slate-400">
                            {new Date(mov.createdAt).toLocaleString()}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
