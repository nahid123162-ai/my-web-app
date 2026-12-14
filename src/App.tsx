import { useCallback, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, testConnection } from './firebase/config';
import {
  assignOutletOwner,
  assignOutletStaffMember,
  cancelAtmCardTransferTx,
  checkInAttendance,
  checkOutAttendance,
  confirmAtmCardTransferTx,
  createOutletWithOwnerBatch,
  createRemittance,
  deliverAtmCardTx,
  ensureUserProfile,
  initiateAtmCardTransferTx,
  loadWorkspaceData,
  markNotificationRead,
  receiveAtmCard,
  reviewLeaveRequest,
  saveBrandingSettings,
  saveCustomerAndKyc,
  saveEmployee,
  saveOutlet,
  saveReportRecord,
  seedDemoWorkspaceToFirestore,
  submitLeaveRequest,
  toggleOutletStatus,
  updateAtmCardDetails,
  updateKycStatus,
  updateRemittanceStatus,
  updateUserAccess,
  uploadOperationalDocument,
} from './firebase/firestoreService';
import { createPreviewWorkspaceData } from './data/previewSeed';
import {
  formatAndValidateMaskedCardRef,
  sanitizeCode,
  validateCardDelivery,
  validateCardTransferConfirmation,
  validateCardTransferInitiation,
  validateLoginPasswordStrength,
  validateOutletCreationPermission,
} from './utils/domainRules';
import type {
  AssignOutletOwnerInput,
  AssignOutletStaffInput,
  AtmCard,
  AtmCardStatus,
  AtmCardTransfer,
  AttendanceRecord,
  BrandingSetting,
  CreateOutletWithOwnerInput,
  Customer,
  DocumentRecord,
  Employee,
  KycRecord,
  KycStatus,
  Language,
  LeaveRequest,
  NavTab,
  Outlet,
  RemittanceRecord,
  ReportRecord,
  UserProfile,
  UserRole,
  WorkspaceData,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandMark } from './components/BrandMark';
import { LoginPortal } from './components/LoginPortal';
import { AppShell } from './components/AppShell';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { DashboardView } from './components/DashboardView';
import { OutletsView } from './components/OutletsView';
import { EmployeesView } from './components/EmployeesView';
import { KycCustomersView } from './components/KycCustomersView';
import { AttendanceLeaveView } from './components/AttendanceLeaveView';
import { RemittanceView } from './components/RemittanceView';
import { AtmCardsView } from './components/AtmCardsView';
import { DocumentsReportsView } from './components/DocumentsReportsView';
import { RegionalPanelsView } from './components/RegionalPanelsView';
import { AuditNotificationsView } from './components/AuditNotificationsView';
import { SettingsGuideView } from './components/SettingsGuideView';
import { WorkspaceSkeleton } from './components/EnterprisePrimitives';
import { OfflineIndicator } from './components/PWAInstallControls';

const DEFAULT_BRANDING: BrandingSetting = {
  authorizedLogoUrl: '/assets/aistudio/1797265963849_673a55b6.jpg',
  logoMode: 'attached',
  tagline: 'Smart Banking. Smarter Management.',
  updatedByUid: 'system',
};

function AppContent() {
  const [lang, setLang] = useState<Language>('en');
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  });
  const [workspaceData, setWorkspaceData] = useState<WorkspaceData>(() => createPreviewWorkspaceData());
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedOutletId, setSelectedOutletId] = useState<string>('ALL');
  const [searchOpen, setSearchOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        setIsPreviewMode(false);
        setLoadingData(true);
        try {
          const prof = await ensureUserProfile(fbUser);
          setUserProfile(prof);
          const data = await loadWorkspaceData(prof);
          setWorkspaceData(data);
        } finally {
          setLoadingData(false);
        }
      } else {
        setUserProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Initialize preview user when ?autostart=1
  useEffect(() => {
    if (isPreviewMode && !firebaseUser && !userProfile) {
      const previewAdmin = workspaceData.users[0];
      setUserProfile(previewAdmin);
    }
  }, [isPreviewMode, firebaseUser, userProfile, workspaceData.users]);

  const refreshFirestore = useCallback(async () => {
    if (!userProfile || isPreviewMode) return;
    setLoadingData(true);
    try {
      const data = await loadWorkspaceData(userProfile);
      setWorkspaceData(data);
    } finally {
      setLoadingData(false);
    }
  }, [userProfile, isPreviewMode]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthenticating(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthenticating(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Email Sign-In failed. Ensure Email/Password is enabled in Firebase Console.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handlePasswordReset = async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setIsAuthenticating(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(`Password reset email sent to ${email}.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to send password reset email.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleStartPreview = (role: UserRole = 'super_admin') => {
    const seed = createPreviewWorkspaceData();
    const matchedUser = seed.users.find((u) => u.role === role) || seed.users[0];
    setWorkspaceData(seed);
    setUserProfile(matchedUser);
    setSelectedOutletId(matchedUser.outletId === 'ALL' ? 'ALL' : matchedUser.outletId);
    setIsPreviewMode(true);
    setActiveTab('dashboard');
  };

  const handleSwitchPreviewRole = (role: UserRole) => {
    const matched = workspaceData.users.find((u) => u.role === role) || {
      ...workspaceData.users[0],
      role,
      outletId: role === 'super_admin' || role === 'area_manager' || role === 'sales_manager' ? 'ALL' : 'OUTLET-DHK-01',
    };
    setUserProfile(matched);
    setSelectedOutletId(matched.outletId === 'ALL' ? 'ALL' : matched.outletId);
  };

  const handleLogout = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setIsPreviewMode(false);
    setUserProfile(null);
    setActiveTab('dashboard');
  };

  // --- Unified Handlers (Firestore in Production, Deterministic State in Preview) ---
  const appendPreviewAudit = (action: string, targetCollection: string, targetId: string, details: string, outletId = 'ALL') => {
    if (!userProfile) return;
    setWorkspaceData((prev) => ({
      ...prev,
      auditLogs: [
        {
          id: `AUD-${Date.now()}`,
          outletId,
          actorUid: userProfile.uid,
          actorName: userProfile.displayName,
          actorEmail: userProfile.email,
          actorRole: userProfile.role,
          action,
          targetCollection,
          targetId,
          details,
          createdAt: new Date().toISOString(),
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const handleSaveOutlet = async (
    outlet: Omit<Outlet, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const id = existingId || sanitizeCode(outlet.outletCode);
      setWorkspaceData((prev) => ({
        ...prev,
        outlets: existingId
          ? prev.outlets.map((o) =>
              o.id === existingId ? { ...o, ...outlet, updatedAt: new Date().toISOString() } : o
            )
          : [
              { ...outlet, id, createdBy: userProfile.uid, createdAt: new Date().toISOString() },
              ...prev.outlets,
            ],
      }));
      appendPreviewAudit(
        existingId ? 'UPDATE_OUTLET' : 'CREATE_OUTLET',
        'outlets',
        id,
        `Updated outlet ${outlet.name} (${outlet.district})`,
        id
      );
      return;
    }
    await saveOutlet(userProfile, outlet, existingId);
    await refreshFirestore();
  };

  const handleCreateOutletWithOwner = async (
    input: CreateOutletWithOwnerInput
  ): Promise<{ outletId: string; ownerUid?: string; verificationEmailSent: boolean }> => {
    if (!userProfile) throw new Error('Not authenticated.');
    const perm = validateOutletCreationPermission(userProfile);
    if (!perm.ok) throw new Error(perm.error);

    if (isPreviewMode) {
      const cleanedCode = sanitizeCode(input.outlet.outletCode);
      const outletId = sanitizeCode(input.outletId || cleanedCode);
      if (workspaceData.outlets.some((o) => o.id === outletId || o.outletCode === cleanedCode)) {
        throw new Error(`Outlet ID "${outletId}" already exists.`);
      }
      let ownerUid = input.existingOwnerUid?.trim() || '';
      if (input.ownerProvisionMode === 'create_account') {
        const pwCheck = validateLoginPasswordStrength(input.ownerPassword || '');
        if (!pwCheck.ok) throw new Error(pwCheck.error);
        ownerUid = `preview-owner-${Date.now().toString().slice(-5)}`;
      }
      const now = new Date().toISOString();
      const today = now.slice(0, 10);

      const newOutlet: Outlet = {
        ...input.outlet,
        id: outletId,
        outletCode: cleanedCode,
        ownerUid: ownerUid || undefined,
        createdBy: userProfile.uid,
        createdAt: now,
        updatedAt: now,
      };

      const newEmployees: Employee[] = [];
      if (ownerUid) {
        newEmployees.push({
          id: `EMP-OWN-${Date.now().toString().slice(-4)}`,
          employeeCode: sanitizeCode(`OWN-${cleanedCode}`).slice(0, 32),
          outletId,
          userId: ownerUid,
          fullName: input.outlet.ownerName,
          role: 'outlet_owner',
          designation: 'Outlet Owner',
          phone: input.ownerPhone || input.outlet.contact,
          email: input.outlet.ownerEmail || input.outlet.email,
          joiningDate: today,
          status: 'active',
          createdBy: userProfile.uid,
          createdAt: now,
        });
      }
      if (input.createManagerEmployeeRecord && input.outlet.managerName.trim().length >= 2) {
        newEmployees.push({
          id: `EMP-MGR-${Date.now().toString().slice(-4)}`,
          employeeCode: sanitizeCode(`MGR-${cleanedCode}`).slice(0, 32),
          outletId,
          userId: input.outlet.managerUid || '',
          fullName: input.outlet.managerName,
          role: 'outlet_manager',
          designation: 'Outlet Manager',
          phone: input.outlet.contact,
          email: input.outlet.managerEmail || input.outlet.email,
          joiningDate: today,
          status: 'active',
          createdBy: userProfile.uid,
          createdAt: now,
        });
      }

      setWorkspaceData((prev) => {
        let nextUsers = [...prev.users];
        if (input.ownerProvisionMode === 'create_account' && ownerUid) {
          nextUsers = [
            {
              id: ownerUid,
              uid: ownerUid,
              email: input.outlet.ownerEmail || '',
              displayName: input.outlet.ownerName,
              role: 'outlet_owner',
              outletId,
              phone: input.ownerPhone || input.outlet.contact,
              status: 'active',
              createdAt: now,
              updatedAt: now,
            },
            ...nextUsers,
          ];
        } else if (input.ownerProvisionMode === 'link_existing' && ownerUid) {
          nextUsers = nextUsers.map((u) =>
            u.uid === ownerUid ? { ...u, role: 'outlet_owner', outletId, status: 'active', updatedAt: now } : u
          );
        }

        return {
          ...prev,
          outlets: [newOutlet, ...prev.outlets],
          users: nextUsers,
          employees: [...newEmployees, ...prev.employees],
          notifications: [
            {
              id: `NOTIF-${Date.now()}`,
              outletId,
              targetRole: 'outlet_owner',
              title: `Outlet Activated: ${newOutlet.name}`,
              message: `Outlet ${cleanedCode} (${newOutlet.district}, ${newOutlet.upazila}) provisioned by Super Admin.`,
              category: 'system',
              isRead: false,
              createdByUid: userProfile.uid,
              createdAt: now,
            },
            ...prev.notifications,
          ],
          auditLogs: [
            {
              id: `AUD-${Date.now()}-2`,
              outletId,
              actorUid: userProfile.uid,
              actorName: userProfile.displayName,
              actorEmail: userProfile.email,
              actorRole: userProfile.role,
              action: 'ASSIGN_OUTLET_OWNER',
              targetCollection: 'outlets',
              targetId: outletId,
              details: `Assigned Outlet Owner ${input.outlet.ownerName}${
                input.outlet.ownerEmail ? ` (${input.outlet.ownerEmail})` : ''
              } · mode=${input.ownerProvisionMode}`,
              createdAt: now,
            },
            {
              id: `AUD-${Date.now()}-1`,
              outletId,
              actorUid: userProfile.uid,
              actorName: userProfile.displayName,
              actorEmail: userProfile.email,
              actorRole: userProfile.role,
              action: 'CREATE_OUTLET',
              targetCollection: 'outlets',
              targetId: outletId,
              details: `Created outlet ${newOutlet.name} (${cleanedCode}) in ${newOutlet.district}, ${newOutlet.upazila}`,
              createdAt: now,
            },
            ...prev.auditLogs,
          ],
        };
      });
      return { outletId, ownerUid: ownerUid || undefined, verificationEmailSent: false };
    }

    const res = await createOutletWithOwnerBatch(userProfile, input);
    await refreshFirestore();
    return res;
  };

  const handleAssignOutletOwner = async (
    input: AssignOutletOwnerInput
  ): Promise<{ ownerUid?: string; verificationEmailSent: boolean }> => {
    if (!userProfile) throw new Error('Not authenticated.');
    const perm = validateOutletCreationPermission(userProfile);
    if (!perm.ok) throw new Error(perm.error);

    if (isPreviewMode) {
      let ownerUid = input.existingUserUid?.trim() || '';
      if (input.mode === 'create_account') {
        const pwCheck = validateLoginPasswordStrength(input.password || '');
        if (!pwCheck.ok) throw new Error(pwCheck.error);
        ownerUid = `preview-owner-${Date.now().toString().slice(-5)}`;
      }
      const now = new Date().toISOString();
      setWorkspaceData((prev) => {
        let nextUsers = [...prev.users];
        if (input.mode === 'create_account' && ownerUid) {
          nextUsers = [
            {
              id: ownerUid,
              uid: ownerUid,
              email: input.ownerEmail,
              displayName: input.ownerName,
              role: 'outlet_owner',
              outletId: input.outlet.id,
              phone: input.ownerPhone || input.outlet.contact,
              status: 'active',
              createdAt: now,
              updatedAt: now,
            },
            ...nextUsers,
          ];
        } else if (input.mode === 'link_existing' && ownerUid) {
          nextUsers = nextUsers.map((u) =>
            u.uid === ownerUid
              ? { ...u, role: 'outlet_owner', outletId: input.outlet.id, status: 'active', updatedAt: now }
              : u
          );
        }
        return {
          ...prev,
          outlets: prev.outlets.map((o) =>
            o.id === input.outlet.id
              ? { ...o, ownerName: input.ownerName, ownerEmail: input.ownerEmail, ownerUid: ownerUid || o.ownerUid, updatedAt: now }
              : o
          ),
          users: nextUsers,
        };
      });
      appendPreviewAudit(
        'ASSIGN_OUTLET_OWNER',
        'outlets',
        input.outlet.id,
        `Assigned Outlet Owner ${input.ownerName} (${input.ownerEmail}) to ${input.outlet.outletCode}`,
        input.outlet.id
      );
      return { ownerUid: ownerUid || undefined, verificationEmailSent: false };
    }

    const res = await assignOutletOwner(userProfile, input);
    await refreshFirestore();
    return res;
  };

  const handleAssignOutletStaff = async (
    input: AssignOutletStaffInput
  ): Promise<{ employeeId: string; userUid?: string; verificationEmailSent: boolean }> => {
    if (!userProfile) throw new Error('Not authenticated.');
    if (isPreviewMode) {
      let userUid = input.existingUserUid?.trim() || '';
      if (input.createAuthAccount) {
        if (userProfile.role !== 'super_admin') {
          throw new Error('Only Super Admin can provision new login accounts.');
        }
        const pwCheck = validateLoginPasswordStrength(input.password || '');
        if (!pwCheck.ok) throw new Error(pwCheck.error);
        userUid = `preview-staff-${Date.now().toString().slice(-5)}`;
      }
      const now = new Date().toISOString();
      const employeeId = `EMP-${Date.now().toString().slice(-4)}`;
      const employeeCode = sanitizeCode(
        `${input.role === 'outlet_manager' ? 'MGR' : 'EMP'}-${input.outlet.outletCode.slice(-3)}-${Date.now().toString().slice(-3)}`
      );
      const newEmp: Employee = {
        id: employeeId,
        employeeCode,
        outletId: input.outlet.id,
        userId: userUid,
        fullName: input.fullName,
        role: input.role,
        designation: input.designation,
        phone: input.phone,
        email: input.email,
        nidMasked: input.nidMasked || '',
        joiningDate: input.joiningDate,
        status: 'active',
        createdBy: userProfile.uid,
        createdAt: now,
      };
      setWorkspaceData((prev) => {
        let nextUsers = [...prev.users];
        if (input.createAuthAccount && userUid) {
          nextUsers = [
            {
              id: userUid,
              uid: userUid,
              email: input.email,
              displayName: input.fullName,
              role: input.role,
              outletId: input.outlet.id,
              phone: input.phone,
              status: 'active',
              createdAt: now,
              updatedAt: now,
            },
            ...nextUsers,
          ];
        } else if (userUid) {
          nextUsers = nextUsers.map((u) =>
            u.uid === userUid ? { ...u, role: input.role, outletId: input.outlet.id, status: 'active', updatedAt: now } : u
          );
        }
        return {
          ...prev,
          employees: [newEmp, ...prev.employees],
          users: nextUsers,
          outlets:
            input.role === 'outlet_manager'
              ? prev.outlets.map((o) =>
                  o.id === input.outlet.id
                    ? { ...o, managerName: input.fullName, managerEmail: input.email, managerUid: userUid || o.managerUid, updatedAt: now }
                    : o
                )
              : prev.outlets,
        };
      });
      appendPreviewAudit(
        input.role === 'outlet_manager' ? 'ASSIGN_OUTLET_MANAGER' : 'CREATE_EMPLOYEE',
        'employees',
        employeeId,
        `Assigned ${input.fullName} as ${input.role === 'outlet_manager' ? 'Outlet Manager' : 'Employee'} for ${input.outlet.outletCode}`,
        input.outlet.id
      );
      return { employeeId, userUid: userUid || undefined, verificationEmailSent: false };
    }

    const res = await assignOutletStaffMember(userProfile, input);
    await refreshFirestore();
    return res;
  };

  const handleToggleOutletStatus = async (outlet: Outlet) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const next = outlet.status === 'active' ? 'suspended' : 'active';
      setWorkspaceData((prev) => ({
        ...prev,
        outlets: prev.outlets.map((o) => (o.id === outlet.id ? { ...o, status: next, updatedAt: new Date().toISOString() } : o)),
      }));
      appendPreviewAudit(
        next === 'active' ? 'ACTIVATE_OUTLET' : 'DEACTIVATE_OUTLET',
        'outlets',
        outlet.id,
        `${next === 'active' ? 'Activated' : 'Deactivated'} outlet ${outlet.name} (${outlet.outletCode})`,
        outlet.id
      );
      return;
    }
    await toggleOutletStatus(userProfile, outlet);
    await refreshFirestore();
  };

  const handleSaveEmployee = async (
    emp: Omit<Employee, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const id = existingId || `EMP-${Date.now().toString().slice(-4)}`;
      setWorkspaceData((prev) => ({
        ...prev,
        employees: existingId
          ? prev.employees.map((e) => (e.id === existingId ? { ...e, ...emp } : e))
          : [{ ...emp, id, createdBy: userProfile.uid, createdAt: new Date().toISOString() }, ...prev.employees],
      }));
      appendPreviewAudit(existingId ? 'UPDATE_EMPLOYEE' : 'CREATE_EMPLOYEE', 'employees', id, emp.fullName, emp.outletId);
      return;
    }
    await saveEmployee(userProfile, emp, existingId);
    await refreshFirestore();
  };

  const handleUpdateUserAccess = async (
    target: UserProfile,
    updates: Pick<UserProfile, 'role' | 'outletId' | 'status'>
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.uid === target.uid ? { ...u, ...updates } : u)),
      }));
      appendPreviewAudit('UPDATE_USER_ACCESS', 'users', target.uid, `${target.email} -> ${updates.role}`, updates.outletId);
      return;
    }
    await updateUserAccess(userProfile, target, updates);
    await refreshFirestore();
  };

  const handleRegisterCustomerKyc = async (
    customer: Omit<Customer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    kyc: Omit<KycRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const cusId = `CUS-${Date.now().toString().slice(-4)}`;
      const kycId = `KYC-${Date.now().toString().slice(-4)}`;
      setWorkspaceData((prev) => ({
        ...prev,
        customers: [{ ...customer, id: cusId, createdBy: userProfile.uid, createdAt: new Date().toISOString() }, ...prev.customers],
        kycRecords: [{ ...kyc, id: kycId, createdBy: userProfile.uid, createdAt: new Date().toISOString() }, ...prev.kycRecords],
      }));
      appendPreviewAudit('REGISTER_CUSTOMER_KYC', 'kyc_records', kycId, `${customer.fullName} (${kyc.kycRef})`, customer.outletId);
      return;
    }
    await saveCustomerAndKyc(userProfile, customer, kyc);
    await refreshFirestore();
  };

  const handleUpdateKycStatus = async (kyc: KycRecord, status: KycStatus, remarks: string) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        kycRecords: prev.kycRecords.map((k) =>
          k.id === kyc.id ? { ...k, verificationStatus: status, verifiedBy: userProfile.displayName, remarks } : k
        ),
      }));
      appendPreviewAudit('KYC_STATUS_UPDATE', 'kyc_records', kyc.id, `${kyc.kycRef} -> ${status}`, kyc.outletId);
      return;
    }
    await updateKycStatus(userProfile, kyc, status, remarks);
    await refreshFirestore();
  };

  const handleCheckIn = async (payload: {
    outletId: string;
    employeeId: string;
    employeeName: string;
    status: 'present' | 'late';
    gpsConsent: boolean;
    latitude?: number;
    longitude?: number;
    remarks?: string;
    selfieFile?: File | null;
  }) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const now = new Date();
      const rec: AttendanceRecord = {
        id: `ATT-${Date.now().toString().slice(-4)}`,
        outletId: payload.outletId,
        employeeId: payload.employeeId,
        employeeName: payload.employeeName,
        userId: userProfile.uid,
        dateKey: now.toISOString().slice(0, 10),
        checkInTime: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        status: payload.status,
        gpsConsent: payload.gpsConsent,
        latitude: payload.latitude,
        longitude: payload.longitude,
        remarks: payload.remarks,
        createdAt: now.toISOString(),
      };
      setWorkspaceData((prev) => ({ ...prev, attendance: [rec, ...prev.attendance] }));
      appendPreviewAudit('ATTENDANCE_CHECK_IN', 'attendance', rec.id, `${rec.employeeName} checked in`, rec.outletId);
      return;
    }
    await checkInAttendance(userProfile, payload);
    await refreshFirestore();
  };

  const handleCheckOut = async (record: AttendanceRecord) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const checkOutTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      setWorkspaceData((prev) => ({
        ...prev,
        attendance: prev.attendance.map((a) =>
          a.id === record.id ? { ...a, checkOutTime, status: 'checked_out' } : a
        ),
      }));
      return;
    }
    await checkOutAttendance(userProfile, record);
    await refreshFirestore();
  };

  const handleSubmitLeave = async (
    req: Omit<LeaveRequest, 'id' | 'userId' | 'status' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const item: LeaveRequest = {
        ...req,
        id: `LEV-${Date.now().toString().slice(-4)}`,
        userId: userProfile.uid,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setWorkspaceData((prev) => ({ ...prev, leaveRequests: [item, ...prev.leaveRequests] }));
      return;
    }
    await submitLeaveRequest(userProfile, req);
    await refreshFirestore();
  };

  const handleReviewLeave = async (
    leave: LeaveRequest,
    status: 'approved' | 'rejected',
    remarks: string
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        leaveRequests: prev.leaveRequests.map((l) =>
          l.id === leave.id ? { ...l, status, reviewedBy: userProfile.displayName, reviewRemarks: remarks } : l
        ),
      }));
      return;
    }
    await reviewLeaveRequest(userProfile, leave, status, remarks);
    await refreshFirestore();
  };

  const handleCreateRemittance = async (
    rem: Omit<RemittanceRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const item: RemittanceRecord = {
        ...rem,
        id: `REM-${Date.now().toString().slice(-4)}`,
        createdBy: userProfile.uid,
        createdAt: new Date().toISOString(),
      };
      setWorkspaceData((prev) => ({ ...prev, remittances: [item, ...prev.remittances] }));
      appendPreviewAudit('CREATE_REMITTANCE', 'remittances', item.id, `${item.remittanceRef} BDT ${item.amountBDT}`, item.outletId);
      return;
    }
    await createRemittance(userProfile, rem);
    await refreshFirestore();
  };

  const handleUpdateRemittanceStatus = async (
    rem: RemittanceRecord,
    status: RemittanceRecord['status']
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        remittances: prev.remittances.map((r) =>
          r.id === rem.id ? { ...r, status, handledBy: userProfile.displayName } : r
        ),
      }));
      return;
    }
    await updateRemittanceStatus(userProfile, rem, status);
    await refreshFirestore();
  };

  const handleReceiveCard = async (
    card: Omit<AtmCard, 'id' | 'lastUpdatedBy' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!userProfile) return;
    const maskedCheck = formatAndValidateMaskedCardRef(card.maskedCardRef);
    if (!maskedCheck.valid) throw new Error(maskedCheck.error);
    if (isPreviewMode) {
      const id = `CARD-${Date.now().toString().slice(-4)}`;
      const newCard: AtmCard = {
        ...card,
        id,
        lastUpdatedBy: userProfile.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setWorkspaceData((prev) => ({
        ...prev,
        atmCards: [newCard, ...prev.atmCards],
        atmCardMovements: [
          {
            id: `MOV-${Date.now()}`,
            cardId: id,
            cardRef: card.cardRef,
            outletId: card.currentOutletId,
            action: 'RECEIVED_IN_STOCK',
            actorUid: userProfile.uid,
            actorName: userProfile.displayName,
            remarks: card.remarks,
            createdAt: new Date().toISOString(),
          },
          ...prev.atmCardMovements,
        ],
      }));
      appendPreviewAudit('RECEIVE_ATM_CARD', 'atm_cards', id, `${card.cardRef} received`, card.currentOutletId);
      return;
    }
    await receiveAtmCard(userProfile, card);
    await refreshFirestore();
  };

  const handleUpdateCard = async (
    card: AtmCard,
    updates: {
      status: AtmCardStatus;
      customerRef: string;
      customerName: string;
      responsibleEmployee: string;
      remarks: string;
    }
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        atmCards: prev.atmCards.map((c) => (c.id === card.id ? { ...c, ...updates, updatedAt: new Date().toISOString() } : c)),
        atmCardMovements: [
          {
            id: `MOV-${Date.now()}`,
            cardId: card.id,
            cardRef: card.cardRef,
            outletId: card.currentOutletId,
            action: `STATUS_${updates.status.toUpperCase()}`,
            actorUid: userProfile.uid,
            actorName: userProfile.displayName,
            remarks: updates.remarks,
            createdAt: new Date().toISOString(),
          },
          ...prev.atmCardMovements,
        ],
      }));
      return;
    }
    await updateAtmCardDetails(userProfile, card, updates);
    await refreshFirestore();
  };

  const handleInitiateTransfer = async (card: AtmCard, toOutletId: string, remarks: string) => {
    if (!userProfile) return;
    const check = validateCardTransferInitiation(card, card.currentOutletId, toOutletId, userProfile, workspaceData.atmCardTransfers);
    if (!check.ok) throw new Error(check.error);

    if (isPreviewMode) {
      const trId = `TRF-${Date.now().toString().slice(-4)}`;
      const tr: AtmCardTransfer = {
        id: trId,
        transferRef: `TRF-${Date.now().toString().slice(-6)}`,
        cardId: card.id,
        cardRef: card.cardRef,
        maskedCardRef: card.maskedCardRef,
        fromOutletId: card.currentOutletId,
        toOutletId,
        senderUid: userProfile.uid,
        senderName: userProfile.displayName,
        transferDate: new Date().toISOString().slice(0, 10),
        remarks,
        status: 'pending_confirmation',
        createdAt: new Date().toISOString(),
      };
      setWorkspaceData((prev) => ({
        ...prev,
        atmCardTransfers: [tr, ...prev.atmCardTransfers],
        atmCards: prev.atmCards.map((c) =>
          c.id === card.id ? { ...c, status: 'pending_transfer', pendingTransferId: trId, remarks: `Transfer pending to ${toOutletId}` } : c
        ),
        atmCardMovements: [
          {
            id: `MOV-${Date.now()}`,
            cardId: card.id,
            cardRef: card.cardRef,
            outletId: card.currentOutletId,
            fromOutletId: card.currentOutletId,
            toOutletId,
            action: 'TRANSFER_INITIATED',
            actorUid: userProfile.uid,
            actorName: userProfile.displayName,
            remarks,
            createdAt: new Date().toISOString(),
          },
          ...prev.atmCardMovements,
        ],
      }));
      appendPreviewAudit('INITIATE_CARD_TRANSFER', 'atm_card_transfers', trId, `${card.cardRef} -> ${toOutletId}`, card.currentOutletId);
      return;
    }
    await initiateAtmCardTransferTx(userProfile, card, toOutletId, remarks);
    await refreshFirestore();
  };

  const handleConfirmTransfer = async (transfer: AtmCardTransfer, remarks: string) => {
    if (!userProfile) return;
    const cardObj = workspaceData.atmCards.find((c) => c.id === transfer.cardId);
    if (!cardObj) return;
    const check = validateCardTransferConfirmation(transfer, cardObj, userProfile);
    if (!check.ok) throw new Error(check.error);

    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        atmCardTransfers: prev.atmCardTransfers.map((tr) =>
          tr.id === transfer.id
            ? { ...tr, status: 'confirmed', receiverUid: userProfile.uid, receiverName: userProfile.displayName, remarks }
            : tr
        ),
        atmCards: prev.atmCards.map((c) =>
          c.id === transfer.cardId
            ? {
                ...c,
                currentOutletId: transfer.toOutletId,
                previousOutletId: transfer.fromOutletId,
                pendingTransferId: '',
                status: 'in_stock',
                responsibleEmployee: userProfile.displayName,
                remarks: `Confirmed at ${transfer.toOutletId}`,
              }
            : c
        ),
        atmCardMovements: [
          {
            id: `MOV-${Date.now()}`,
            cardId: transfer.cardId,
            cardRef: transfer.cardRef,
            outletId: transfer.toOutletId,
            fromOutletId: transfer.fromOutletId,
            toOutletId: transfer.toOutletId,
            action: 'TRANSFER_CONFIRMED_IN_STOCK',
            actorUid: userProfile.uid,
            actorName: userProfile.displayName,
            remarks,
            createdAt: new Date().toISOString(),
          },
          ...prev.atmCardMovements,
        ],
      }));
      appendPreviewAudit('CONFIRM_CARD_TRANSFER', 'atm_card_transfers', transfer.id, `Confirmed ${transfer.cardRef} into ${transfer.toOutletId}`, transfer.toOutletId);
      return;
    }
    await confirmAtmCardTransferTx(userProfile, transfer, remarks);
    await refreshFirestore();
  };

  const handleCancelTransfer = async (transfer: AtmCardTransfer, reason: string) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        atmCardTransfers: prev.atmCardTransfers.map((tr) =>
          tr.id === transfer.id ? { ...tr, status: 'cancelled', remarks: reason } : tr
        ),
        atmCards: prev.atmCards.map((c) =>
          c.id === transfer.cardId ? { ...c, status: 'in_stock', pendingTransferId: '', remarks: reason } : c
        ),
      }));
      return;
    }
    await cancelAtmCardTransferTx(userProfile, transfer, reason);
    await refreshFirestore();
  };

  const handleDeliverCard = async (
    card: AtmCard,
    payload: {
      customerRef: string;
      customerName: string;
      recipientSignatureName: string;
      remarks: string;
    }
  ) => {
    if (!userProfile) return;
    const check = validateCardDelivery(
      card,
      card.currentOutletId,
      payload.customerRef,
      payload.customerName,
      payload.recipientSignatureName,
      userProfile
    );
    if (!check.ok) throw new Error(check.error);

    if (isPreviewMode) {
      const delId = `DEL-${Date.now().toString().slice(-4)}`;
      setWorkspaceData((prev) => ({
        ...prev,
        atmCardDeliveries: [
          {
            id: delId,
            deliveryRef: `DEL-${Date.now().toString().slice(-6)}`,
            cardId: card.id,
            cardRef: card.cardRef,
            maskedCardRef: card.maskedCardRef,
            outletId: card.currentOutletId,
            customerRef: payload.customerRef,
            customerName: payload.customerName,
            deliveredByUid: userProfile.uid,
            deliveredByName: userProfile.displayName,
            recipientSignatureName: payload.recipientSignatureName,
            deliveryDate: new Date().toISOString().slice(0, 10),
            remarks: payload.remarks,
            status: 'delivered',
            createdAt: new Date().toISOString(),
          },
          ...prev.atmCardDeliveries,
        ],
        atmCards: prev.atmCards.map((c) =>
          c.id === card.id
            ? {
                ...c,
                status: 'delivered',
                customerRef: payload.customerRef,
                customerName: payload.customerName,
                remarks: `Delivered to ${payload.customerName}`,
              }
            : c
        ),
        atmCardMovements: [
          {
            id: `MOV-${Date.now()}`,
            cardId: card.id,
            cardRef: card.cardRef,
            outletId: card.currentOutletId,
            action: 'DELIVERED_TO_CUSTOMER',
            actorUid: userProfile.uid,
            actorName: userProfile.displayName,
            remarks: `Signed by ${payload.recipientSignatureName}`,
            createdAt: new Date().toISOString(),
          },
          ...prev.atmCardMovements,
        ],
      }));
      appendPreviewAudit('DELIVER_ATM_CARD', 'atm_card_deliveries', delId, `Delivered ${card.cardRef} to ${payload.customerName}`, card.currentOutletId);
      return;
    }
    await deliverAtmCardTx(userProfile, card, payload);
    await refreshFirestore();
  };

  const handleUploadDocument = async (payload: {
    outletId: string;
    title: string;
    category: DocumentRecord['category'];
    file: File;
  }) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const docRec: DocumentRecord = {
        id: `DOC-${Date.now().toString().slice(-4)}`,
        outletId: payload.outletId,
        title: payload.title,
        category: payload.category,
        fileName: payload.file.name,
        fileType: payload.file.type || 'application/pdf',
        fileSizeBytes: payload.file.size,
        storagePath: `preview/${payload.file.name}`,
        downloadUrl: '',
        uploadedByUid: userProfile.uid,
        uploadedByName: userProfile.displayName,
        createdAt: new Date().toISOString(),
      };
      setWorkspaceData((prev) => ({ ...prev, documents: [docRec, ...prev.documents] }));
      return;
    }
    await uploadOperationalDocument(userProfile, payload);
    await refreshFirestore();
  };

  const handleSaveReportMeta = async (
    report: Omit<ReportRecord, 'id' | 'generatedByUid' | 'generatedByName' | 'createdAt'>
  ) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      const rpt: ReportRecord = {
        ...report,
        id: `RPT-${Date.now().toString().slice(-4)}`,
        generatedByUid: userProfile.uid,
        generatedByName: userProfile.displayName,
        createdAt: new Date().toISOString(),
      };
      setWorkspaceData((prev) => ({ ...prev, reports: [rpt, ...prev.reports] }));
      return;
    }
    await saveReportRecord(userProfile, report);
    await refreshFirestore();
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === notifId ? { ...n, isRead: true } : n)),
      }));
      return;
    }
    await markNotificationRead(notifId);
    await refreshFirestore();
  };

  const handleSaveBranding = async (payload: {
    logoMode: BrandingSetting['logoMode'];
    tagline: string;
    logoFile?: File | null;
    currentLogoUrl?: string;
  }) => {
    if (!userProfile) return;
    if (isPreviewMode) {
      setWorkspaceData((prev) => ({
        ...prev,
        branding: {
          ...prev.branding,
          logoMode: payload.logoMode,
          tagline: payload.tagline,
          authorizedLogoUrl:
            payload.logoMode === 'attached'
              ? '/assets/aistudio/1797265963849_673a55b6.jpg'
              : payload.logoMode === 'none'
              ? ''
              : prev.branding.authorizedLogoUrl,
        },
      }));
      return;
    }
    const updated = await saveBrandingSettings(userProfile, payload);
    setWorkspaceData((prev) => ({ ...prev, branding: updated }));
  };

  const handleSeedFirestore = async () => {
    if (!userProfile) return;
    setIsSeeding(true);
    try {
      await seedDemoWorkspaceToFirestore(userProfile);
      await refreshFirestore();
    } finally {
      setIsSeeding(false);
    }
  };

  if (!authReady && !isPreviewMode) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl px-8 py-10 max-w-sm w-full shadow-[0_10px_30px_-12px_rgba(0,59,112,0.12)] flex flex-col items-center gap-5">
          <BrandMark branding={DEFAULT_BRANDING} size="xl" surface="light" />
          <div className="space-y-1">
            <div className="font-display text-xl font-extrabold text-[#003B70] tracking-tight">
              DBBL AGENT PRO
            </div>
            <p className="text-xs font-medium text-slate-500">
              {DEFAULT_BRANDING.tagline}
            </p>
          </div>
          <div className="w-44 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full w-full skeleton-shimmer rounded-full" />
          </div>
          <p className="text-xs font-medium text-slate-600">
            Establishing encrypted Firebase session...
          </p>
        </div>
      </div>
    );
  }

  if (!userProfile) {
    return (
      <LoginPortal
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
        branding={DEFAULT_BRANDING}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onPasswordReset={handlePasswordReset}
        onStartPreview={handleStartPreview}
        authError={authError}
        authNotice={authNotice}
        isAuthenticating={isAuthenticating}
      />
    );
  }

  const unreadCount = workspaceData.notifications.filter((n) => !n.isRead).length;

  return (
    <>
      <AppShell
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={userProfile}
        outlets={workspaceData.outlets}
        selectedOutletId={selectedOutletId}
        onChangeOutlet={setSelectedOutletId}
        unreadNotifications={unreadCount}
        branding={workspaceData.branding}
        isPreviewMode={isPreviewMode}
        onSwitchPreviewRole={isPreviewMode ? handleSwitchPreviewRole : undefined}
        onOpenSearch={() => setSearchOpen(true)}
        onLogout={handleLogout}
      >
        {loadingData ? (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandMark branding={workspaceData.branding} size="sm" surface="light" />
                <div>
                  <div className="font-display text-sm font-bold text-[#003B70]">DBBL AGENT PRO</div>
                  <div className="text-xs text-slate-500">Synchronizing live outlet records from Cloud Firestore...</div>
                </div>
              </div>
              <div className="w-24 h-1.5 rounded-full skeleton-shimmer hidden sm:block" />
            </div>
            <WorkspaceSkeleton />
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardView
                lang={lang}
                user={userProfile}
                data={workspaceData}
                selectedOutletId={selectedOutletId}
                isPreviewMode={isPreviewMode}
                onNavigate={setActiveTab}
                onSeedFirestore={handleSeedFirestore}
                isSeeding={isSeeding}
              />
            )}
            {activeTab === 'outlets' && (
              <OutletsView
                lang={lang}
                user={userProfile}
                outlets={workspaceData.outlets}
                users={workspaceData.users}
                employees={workspaceData.employees}
                customers={workspaceData.customers}
                kycRecords={workspaceData.kycRecords}
                remittances={workspaceData.remittances}
                atmCards={workspaceData.atmCards}
                atmCardTransfers={workspaceData.atmCardTransfers}
                leaveRequests={workspaceData.leaveRequests}
                auditLogs={workspaceData.auditLogs}
                branding={workspaceData.branding}
                onSaveOutlet={handleSaveOutlet}
                onCreateOutletWithOwner={handleCreateOutletWithOwner}
                onAssignOutletOwner={handleAssignOutletOwner}
                onAssignOutletStaff={handleAssignOutletStaff}
                onToggleStatus={handleToggleOutletStatus}
              />
            )}
            {activeTab === 'employees' && (
              <EmployeesView
                lang={lang}
                user={userProfile}
                outlets={workspaceData.outlets}
                employees={workspaceData.employees}
                users={workspaceData.users}
                selectedOutletId={selectedOutletId}
                onSaveEmployee={handleSaveEmployee}
                onUpdateUserAccess={handleUpdateUserAccess}
              />
            )}
            {activeTab === 'kyc_customers' && (
              <KycCustomersView
                lang={lang}
                user={userProfile}
                outlets={workspaceData.outlets}
                customers={workspaceData.customers}
                kycRecords={workspaceData.kycRecords}
                selectedOutletId={selectedOutletId}
                onRegisterCustomerKyc={handleRegisterCustomerKyc}
                onUpdateKycStatus={handleUpdateKycStatus}
              />
            )}
            {activeTab === 'attendance_leave' && (
              <AttendanceLeaveView
                lang={lang}
                user={userProfile}
                outlets={workspaceData.outlets}
                attendance={workspaceData.attendance}
                leaveRequests={workspaceData.leaveRequests}
                selectedOutletId={selectedOutletId}
                onCheckIn={handleCheckIn}
                onCheckOut={handleCheckOut}
                onSubmitLeave={handleSubmitLeave}
                onReviewLeave={handleReviewLeave}
              />
            )}
            {activeTab === 'remittances' && (
              <RemittanceView
                lang={lang}
                user={userProfile}
                outlets={workspaceData.outlets}
                remittances={workspaceData.remittances}
                selectedOutletId={selectedOutletId}
                onCreateRemittance={handleCreateRemittance}
                onUpdateStatus={handleUpdateRemittanceStatus}
              />
            )}
            {activeTab === 'atm_cards' && (
              <AtmCardsView
                lang={lang}
                user={userProfile}
                outlets={workspaceData.outlets}
                cards={workspaceData.atmCards}
                transfers={workspaceData.atmCardTransfers}
                deliveries={workspaceData.atmCardDeliveries}
                movements={workspaceData.atmCardMovements}
                branding={workspaceData.branding}
                selectedOutletId={selectedOutletId}
                onReceiveCard={handleReceiveCard}
                onUpdateCard={handleUpdateCard}
                onInitiateTransfer={handleInitiateTransfer}
                onConfirmTransfer={handleConfirmTransfer}
                onCancelTransfer={handleCancelTransfer}
                onDeliverCard={handleDeliverCard}
              />
            )}
            {activeTab === 'documents_reports' && (
              <DocumentsReportsView
                lang={lang}
                user={userProfile}
                outlets={workspaceData.outlets}
                data={workspaceData}
                branding={workspaceData.branding}
                selectedOutletId={selectedOutletId}
                onUploadDocument={handleUploadDocument}
                onSaveReportMeta={handleSaveReportMeta}
              />
            )}
            {activeTab === 'regional_panels' && (
              <RegionalPanelsView lang={lang} user={userProfile} data={workspaceData} />
            )}
            {activeTab === 'audit_notifications' && (
              <AuditNotificationsView
                lang={lang}
                user={userProfile}
                notifications={workspaceData.notifications}
                auditLogs={workspaceData.auditLogs}
                selectedOutletId={selectedOutletId}
                onMarkRead={handleMarkNotificationRead}
              />
            )}
            {activeTab === 'settings_guide' && (
              <SettingsGuideView
                lang={lang}
                user={userProfile}
                branding={workspaceData.branding}
                onSaveBranding={handleSaveBranding}
              />
            )}
          </>
        )}
      </AppShell>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        lang={lang}
        user={userProfile}
        data={workspaceData}
        onNavigate={setActiveTab}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
