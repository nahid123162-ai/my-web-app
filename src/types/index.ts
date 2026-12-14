export type UserRole =
  | 'super_admin'
  | 'outlet_owner'
  | 'outlet_manager'
  | 'employee'
  | 'sales_manager'
  | 'area_manager';

export type Language = 'en' | 'bn';

export type NavTab =
  | 'dashboard'
  | 'outlets'
  | 'employees'
  | 'kyc_customers'
  | 'attendance_leave'
  | 'remittances'
  | 'atm_cards'
  | 'documents_reports'
  | 'regional_panels'
  | 'audit_notifications'
  | 'settings_guide';

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  outletId: string; // 'ALL' for super_admin / regional managers, specific outletId for outlet-scoped roles, 'UNASSIGNED' for new pending users
  phone?: string;
  status: 'active' | 'suspended' | 'pending';
  createdAt?: string;
  updatedAt?: string;
}

export interface Outlet {
  id: string;
  outletCode: string;
  name: string;
  ownerName: string;
  ownerEmail?: string;
  ownerUid?: string;
  managerName: string;
  managerEmail?: string;
  managerUid?: string;
  district: string;
  upazila: string;
  address: string;
  contact: string;
  email: string;
  status: 'active' | 'suspended';
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Employee {
  id: string;
  employeeCode: string;
  outletId: string;
  userId?: string;
  fullName: string;
  role: Exclude<UserRole, 'super_admin'>;
  designation: string;
  phone: string;
  email: string;
  nidMasked?: string;
  joiningDate: string;
  status: 'active' | 'on_leave' | 'suspended';
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Customer {
  id: string;
  customerRef: string;
  outletId: string;
  fullName: string;
  phone: string;
  nidMasked: string;
  accountRefMasked?: string;
  address?: string;
  district?: string;
  upazila?: string;
  status: 'active' | 'inactive';
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type KycDocType = 'NID' | 'Passport' | 'Birth Certificate' | 'Trade License';
export type KycStatus = 'pending' | 'under_review' | 'verified' | 'rejected';

export interface KycRecord {
  id: string;
  kycRef: string;
  customerRef: string;
  customerName: string;
  outletId: string;
  documentType: KycDocType;
  nidLast4: string;
  verificationStatus: KycStatus;
  riskLevel: 'low' | 'medium' | 'high';
  verifiedBy?: string;
  remarks?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceRecord {
  id: string;
  outletId: string;
  employeeId: string;
  employeeName: string;
  userId: string;
  dateKey: string;
  checkInTime: string;
  checkOutTime?: string;
  status: 'present' | 'late' | 'checked_out';
  selfieUrl?: string;
  gpsConsent: boolean;
  latitude?: number;
  longitude?: number;
  remarks?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LeaveRequest {
  id: string;
  outletId: string;
  employeeId: string;
  employeeName: string;
  userId: string;
  leaveType: 'casual' | 'sick' | 'annual' | 'emergency';
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewRemarks?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type ExchangeChannel =
  | 'Western Union'
  | 'MoneyGram'
  | 'Ria'
  | 'SWIFT'
  | 'bKash/Mobile'
  | 'Other';

export interface RemittanceRecord {
  id: string;
  remittanceRef: string;
  outletId: string;
  senderName: string;
  senderCountry: string;
  beneficiaryName: string;
  beneficiaryPhone: string;
  customerRef?: string;
  amountBDT: number;
  exchangeChannel: ExchangeChannel;
  pinRefMasked: string;
  status: 'pending' | 'disbursed' | 'flagged';
  handledBy: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type AtmCardStatus =
  | 'in_stock'
  | 'assigned'
  | 'ready_for_delivery'
  | 'delivered'
  | 'pending_transfer'
  | 'returned'
  | 'damaged'
  | 'lost';

export interface AtmCard {
  id: string;
  cardRef: string;
  maskedCardRef: string; // Strictly XXXX-XXXX-XXXX-1234
  customerRef?: string;
  customerName?: string;
  currentOutletId: string;
  previousOutletId?: string;
  pendingTransferId?: string;
  receivedDate: string;
  status: AtmCardStatus;
  responsibleEmployee: string;
  remarks?: string;
  lastUpdatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AtmCardTransfer {
  id: string;
  transferRef: string;
  cardId: string;
  cardRef: string;
  maskedCardRef: string;
  fromOutletId: string;
  toOutletId: string;
  senderUid: string;
  senderName: string;
  receiverUid?: string;
  receiverName?: string;
  transferDate: string;
  remarks?: string;
  status: 'pending_confirmation' | 'confirmed' | 'cancelled';
  createdAt?: string;
  updatedAt?: string;
}

export interface AtmCardDelivery {
  id: string;
  deliveryRef: string;
  cardId: string;
  cardRef: string;
  maskedCardRef: string;
  outletId: string;
  customerRef: string;
  customerName: string;
  deliveredByUid: string;
  deliveredByName: string;
  recipientSignatureName: string;
  deliveryDate: string;
  remarks?: string;
  status: 'delivered';
  createdAt?: string;
}

export interface AtmCardMovement {
  id: string;
  cardId: string;
  cardRef: string;
  outletId: string;
  fromOutletId?: string;
  toOutletId?: string;
  action: string;
  actorUid: string;
  actorName: string;
  remarks?: string;
  createdAt?: string;
}

export interface DocumentRecord {
  id: string;
  outletId: string;
  title: string;
  category: 'KYC' | 'Compliance' | 'Agreement' | 'Audit' | 'Remittance' | 'Branding' | 'Other';
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  storagePath: string;
  downloadUrl: string;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt?: string;
}

export interface ReportRecord {
  id: string;
  outletId: string;
  title: string;
  periodType: 'daily' | 'weekly' | 'monthly';
  reportModule: 'summary' | 'atm_cards' | 'remittance' | 'kyc' | 'attendance';
  dateRangeLabel: string;
  generatedByUid: string;
  generatedByName: string;
  totalRecords: number;
  createdAt?: string;
}

export interface NotificationRecord {
  id: string;
  outletId: string;
  targetRole?: string;
  title: string;
  message: string;
  category: 'transfer' | 'kyc' | 'leave' | 'security' | 'system';
  isRead: boolean;
  createdByUid: string;
  createdAt?: string;
}

export interface AuditLogRecord {
  id: string;
  outletId: string;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  actorRole: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
  createdAt?: string;
}

export interface BrandingSetting {
  authorizedLogoUrl?: string;
  logoMode: 'none' | 'attached' | 'custom_upload';
  tagline: string;
  updatedByUid: string;
  updatedAt?: string;
}

export interface WorkspaceData {
  outlets: Outlet[];
  employees: Employee[];
  customers: Customer[];
  kycRecords: KycRecord[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  remittances: RemittanceRecord[];
  atmCards: AtmCard[];
  atmCardTransfers: AtmCardTransfer[];
  atmCardDeliveries: AtmCardDelivery[];
  atmCardMovements: AtmCardMovement[];
  documents: DocumentRecord[];
  reports: ReportRecord[];
  notifications: NotificationRecord[];
  auditLogs: AuditLogRecord[];
  users: UserProfile[];
  branding: BrandingSetting;
}

export interface CreateOutletWithOwnerInput {
  outletId?: string;
  outlet: Omit<Outlet, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;
  ownerProvisionMode: 'create_account' | 'link_existing' | 'metadata_only';
  ownerPassword?: string;
  ownerPhone?: string;
  existingOwnerUid?: string;
  createManagerEmployeeRecord?: boolean;
}

export interface AssignOutletOwnerInput {
  outlet: Outlet;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  mode: 'create_account' | 'link_existing' | 'metadata_only';
  password?: string;
  existingUserUid?: string;
}

export interface AssignOutletStaffInput {
  outlet: Outlet;
  fullName: string;
  email: string;
  phone: string;
  role: 'outlet_manager' | 'employee';
  designation: string;
  nidMasked?: string;
  joiningDate: string;
  existingUserUid?: string;
  createAuthAccount?: boolean;
  password?: string;
}

