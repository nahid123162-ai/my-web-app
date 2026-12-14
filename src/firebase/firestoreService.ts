import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { db, getSecondaryAuth, handleFirestoreError, OperationType, storage } from './config';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  isGlobalRole,
  sanitizeCode,
  validateLoginPasswordStrength,
  validateOutletCreationPermission,
} from '../utils/domainRules';
import type {
  AssignOutletOwnerInput,
  AssignOutletStaffInput,
  AtmCard,
  AtmCardDelivery,
  AtmCardMovement,
  AtmCardStatus,
  AtmCardTransfer,
  AttendanceRecord,
  AuditLogRecord,
  BrandingSetting,
  CreateOutletWithOwnerInput,
  Customer,
  DocumentRecord,
  Employee,
  KycRecord,
  LeaveRequest,
  NotificationRecord,
  Outlet,
  RemittanceRecord,
  ReportRecord,
  UserProfile,
  WorkspaceData,
} from '../types';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${Date.now()}-${rand}`;
}

export async function ensureUserProfile(fbUser: FirebaseUser): Promise<UserProfile> {
  const path = `users/${fbUser.uid}`;
  try {
    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        id: snap.id,
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        role: data.role,
        outletId: data.outletId,
        phone: data.phone || '',
        status: data.status,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    }

    const isAdminEmail = fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && fbUser.emailVerified;
    const newProfile = {
      uid: fbUser.uid,
      email: fbUser.email || 'user@example.com',
      displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Agent User',
      role: isAdminEmail ? 'super_admin' : 'employee',
      outletId: isAdminEmail ? 'ALL' : 'UNASSIGNED',
      phone: fbUser.phoneNumber || '',
      status: isAdminEmail ? 'active' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, newProfile);
    return {
      id: fbUser.uid,
      uid: newProfile.uid,
      email: newProfile.email,
      displayName: newProfile.displayName,
      role: newProfile.role as UserProfile['role'],
      outletId: newProfile.outletId,
      phone: newProfile.phone,
      status: newProfile.status as UserProfile['status'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function fetchScopedCollection<T>(
  collectionName: string,
  profile: UserProfile,
  outletField = 'outletId',
  maxItems = 100
): Promise<T[]> {
  try {
    const colRef = collection(db, collectionName);
    let q;
    if (isGlobalRole(profile.role)) {
      q = query(colRef, orderBy('createdAt', 'desc'), limit(maxItems));
    } else {
      if (!profile.outletId || profile.outletId === 'UNASSIGNED') {
        return [];
      }
      q = query(colRef, where(outletField, '==', profile.outletId), limit(maxItems));
    }
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...data,
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: data.updatedAt ? tsToIso(data.updatedAt) : undefined,
      } as T;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function loadWorkspaceData(profile: UserProfile): Promise<WorkspaceData> {
  if (profile.status !== 'active') {
    return {
      outlets: [],
      employees: [],
      customers: [],
      kycRecords: [],
      attendance: [],
      leaveRequests: [],
      remittances: [],
      atmCards: [],
      atmCardTransfers: [],
      atmCardDeliveries: [],
      atmCardMovements: [],
      documents: [],
      reports: [],
      notifications: [],
      auditLogs: [],
      users: [profile],
      branding: {
        authorizedLogoUrl: '/assets/aistudio/1797265963849_673a55b6.jpg',
        logoMode: 'attached',
        tagline: 'Smart Banking. Smarter Management.',
        updatedByUid: profile.uid,
      },
    };
  }

  // Outlets fetch (respecting strict outlet-level rules)
  let outlets: Outlet[] = [];
  try {
    if (isGlobalRole(profile.role)) {
      const snap = await getDocs(query(collection(db, 'outlets'), limit(100)));
      outlets = snap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: tsToIso(d.data().createdAt) } as Outlet));
    } else if (profile.outletId && profile.outletId !== 'UNASSIGNED') {
      const snap = await getDocs(query(collection(db, 'outlets'), where(documentId(), '==', profile.outletId), limit(1)));
      outlets = snap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: tsToIso(d.data().createdAt) } as Outlet));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'outlets');
  }

  // Transfers fetch (merge outgoing and incoming for outlet roles so Firestore security rules match)
  let atmCardTransfers: AtmCardTransfer[] = [];
  try {
    if (isGlobalRole(profile.role)) {
      const snap = await getDocs(query(collection(db, 'atm_card_transfers'), orderBy('createdAt', 'desc'), limit(100)));
      atmCardTransfers = snap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: tsToIso(d.data().createdAt) } as AtmCardTransfer));
    } else if (profile.outletId && profile.outletId !== 'UNASSIGNED') {
      const [outSnap, inSnap] = await Promise.all([
        getDocs(query(collection(db, 'atm_card_transfers'), where('fromOutletId', '==', profile.outletId), limit(50))),
        getDocs(query(collection(db, 'atm_card_transfers'), where('toOutletId', '==', profile.outletId), limit(50))),
      ]);
      const merged = new Map<string, AtmCardTransfer>();
      [...outSnap.docs, ...inSnap.docs].forEach((d) => {
        merged.set(d.id, { ...d.data(), id: d.id, createdAt: tsToIso(d.data().createdAt) } as AtmCardTransfer);
      });
      atmCardTransfers = Array.from(merged.values());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'atm_card_transfers');
  }

  // Users fetch (only admin/regional/outlet-admin)
  let users: UserProfile[] = [profile];
  try {
    if (isGlobalRole(profile.role)) {
      const snap = await getDocs(query(collection(db, 'users'), limit(100)));
      users = snap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: tsToIso(d.data().createdAt) } as UserProfile));
    } else if (profile.role === 'outlet_owner' || profile.role === 'outlet_manager') {
      const snap = await getDocs(query(collection(db, 'users'), where('outletId', '==', profile.outletId), limit(50)));
      users = snap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: tsToIso(d.data().createdAt) } as UserProfile));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  // Audit logs fetch (only admin/regional/outlet-admin)
  let auditLogs: AuditLogRecord[] = [];
  if (isGlobalRole(profile.role) || profile.role === 'outlet_owner' || profile.role === 'outlet_manager') {
    auditLogs = await fetchScopedCollection<AuditLogRecord>('audit_logs', profile);
  }

  // Notifications fetch
  let notifications: NotificationRecord[] = [];
  try {
    if (isGlobalRole(profile.role)) {
      const snap = await getDocs(query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(50)));
      notifications = snap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: tsToIso(d.data().createdAt) } as NotificationRecord));
    } else {
      const [outletNotifs, allNotifs] = await Promise.all([
        getDocs(query(collection(db, 'notifications'), where('outletId', '==', profile.outletId), limit(30))),
        getDocs(query(collection(db, 'notifications'), where('outletId', '==', 'ALL'), limit(20))),
      ]);
      const merged = new Map<string, NotificationRecord>();
      [...outletNotifs.docs, ...allNotifs.docs].forEach((d) => {
        merged.set(d.id, { ...d.data(), id: d.id, createdAt: tsToIso(d.data().createdAt) } as NotificationRecord);
      });
      notifications = Array.from(merged.values());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }

  // Branding settings
  let branding: BrandingSetting = {
    authorizedLogoUrl: '/assets/aistudio/1797265963849_673a55b6.jpg',
    logoMode: 'attached',
    tagline: 'Smart Banking. Smarter Management.',
    updatedByUid: profile.uid,
  };
  try {
    const bSnap = await getDoc(doc(db, 'settings', 'branding'));
    if (bSnap.exists()) {
      branding = bSnap.data() as BrandingSetting;
    }
  } catch {
    // Non-critical if not yet configured
  }

  const [
    employees,
    customers,
    kycRecords,
    attendance,
    leaveRequests,
    remittances,
    atmCards,
    atmCardDeliveries,
    atmCardMovements,
    documents,
    reports,
  ] = await Promise.all([
    fetchScopedCollection<Employee>('employees', profile),
    fetchScopedCollection<Customer>('customers', profile),
    fetchScopedCollection<KycRecord>('kyc_records', profile),
    fetchScopedCollection<AttendanceRecord>('attendance', profile),
    fetchScopedCollection<LeaveRequest>('leave_requests', profile),
    fetchScopedCollection<RemittanceRecord>('remittances', profile),
    fetchScopedCollection<AtmCard>('atm_cards', profile, 'currentOutletId'),
    fetchScopedCollection<AtmCardDelivery>('atm_card_deliveries', profile),
    fetchScopedCollection<AtmCardMovement>('atm_card_movements', profile),
    fetchScopedCollection<DocumentRecord>('documents', profile),
    fetchScopedCollection<ReportRecord>('reports', profile),
  ]);

  return {
    outlets,
    employees,
    customers,
    kycRecords,
    attendance,
    leaveRequests,
    remittances,
    atmCards,
    atmCardTransfers,
    atmCardDeliveries,
    atmCardMovements,
    documents,
    reports,
    notifications,
    auditLogs,
    users,
    branding,
  };
}

export async function writeAuditLog(
  profile: UserProfile,
  outletId: string,
  action: string,
  targetCollection: string,
  targetId: string,
  details: string
): Promise<void> {
  const id = makeDocId('AUD');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      outletId: outletId || 'ALL',
      actorUid: profile.uid,
      actorName: profile.displayName,
      actorEmail: profile.email,
      actorRole: profile.role,
      action: action.slice(0, 80),
      targetCollection,
      targetId,
      details: details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audit_logs/${id}`);
  }
}

export async function provisionAuthLoginAccount(params: {
  email: string;
  password: string;
  displayName: string;
}): Promise<{ uid: string; verificationEmailSent: boolean }> {
  const cleanEmail = params.email.trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('A valid email address is required to create a Firebase Auth login account.');
  }
  const strength = validateLoginPasswordStrength(params.password);
  if (!strength.ok) {
    throw new Error(strength.error || 'Password does not meet security requirements.');
  }

  const secAuth = await getSecondaryAuth();
  try {
    const cred = await createUserWithEmailAndPassword(secAuth, cleanEmail, params.password);
    if (params.displayName.trim()) {
      await updateProfile(cred.user, { displayName: params.displayName.trim().slice(0, 120) });
    }
    let verificationEmailSent = false;
    try {
      await sendEmailVerification(cred.user);
      verificationEmailSent = true;
    } catch {
      verificationEmailSent = false;
    }
    return { uid: cred.user.uid, verificationEmailSent };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      throw new Error(
        `An authentication account for ${cleanEmail} already exists. Switch to "Assign Existing User" or use a different email.`
      );
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email/Password authentication is currently disabled in Firebase Console. Enable Email/Password under Authentication -> Sign-in method, or use "Assign Existing User".'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('Password is too weak. Use at least 8 characters with letters and numbers.');
    }
    throw err instanceof Error ? err : new Error('Failed to create Firebase login account.');
  } finally {
    await signOut(secAuth).catch(() => undefined);
  }
}

export async function createOutletWithOwnerBatch(
  profile: UserProfile,
  input: CreateOutletWithOwnerInput
): Promise<{ outletId: string; ownerUid?: string; verificationEmailSent: boolean }> {
  const perm = validateOutletCreationPermission(profile);
  if (!perm.ok) {
    throw new Error(perm.error);
  }

  const cleanedCode = sanitizeCode(input.outlet.outletCode).slice(0, 32);
  const outletId = sanitizeCode(input.outletId || cleanedCode).slice(0, 128);
  if (!outletId || cleanedCode.length < 3) {
    throw new Error('Valid unique Outlet ID / Code is required.');
  }

  const existingOutlet = await getDoc(doc(db, 'outlets', outletId));
  if (existingOutlet.exists()) {
    throw new Error(`Outlet ID "${outletId}" already exists. Generate a fresh unique ID and retry.`);
  }

  let ownerUid = input.existingOwnerUid?.trim() || '';
  let verificationEmailSent = false;

  if (input.ownerProvisionMode === 'create_account') {
    if (!input.outlet.ownerEmail?.trim()) {
      throw new Error('Owner email is required when creating a secure login account.');
    }
    const provisioned = await provisionAuthLoginAccount({
      email: input.outlet.ownerEmail,
      password: input.ownerPassword || '',
      displayName: input.outlet.ownerName,
    });
    ownerUid = provisioned.uid;
    verificationEmailSent = provisioned.verificationEmailSent;
  }

  const path = `outlets/${outletId}`;
  try {
    const batch = writeBatch(db);
    const today = new Date().toISOString().slice(0, 10);

    batch.set(doc(db, 'outlets', outletId), {
      outletCode: cleanedCode,
      name: input.outlet.name.trim().slice(0, 120),
      ownerName: input.outlet.ownerName.trim().slice(0, 120),
      ownerEmail: (input.outlet.ownerEmail || '').trim().slice(0, 160),
      ownerUid: ownerUid.slice(0, 128),
      managerName: input.outlet.managerName.trim().slice(0, 120),
      managerEmail: (input.outlet.managerEmail || '').trim().slice(0, 160),
      managerUid: (input.outlet.managerUid || '').trim().slice(0, 128),
      district: input.outlet.district.trim().slice(0, 64),
      upazila: input.outlet.upazila.trim().slice(0, 64),
      address: input.outlet.address.trim().slice(0, 240),
      contact: input.outlet.contact.trim().slice(0, 32),
      email: input.outlet.email.trim().slice(0, 160),
      status: input.outlet.status,
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (ownerUid) {
      const existingUserSnap = await getDoc(doc(db, 'users', ownerUid));
      if (existingUserSnap.exists()) {
        batch.update(doc(db, 'users', ownerUid), {
          displayName: input.outlet.ownerName.trim().slice(0, 120),
          role: 'outlet_owner',
          outletId,
          phone: (input.ownerPhone || input.outlet.contact || '').trim().slice(0, 32),
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'users', ownerUid), {
          uid: ownerUid,
          email: (input.outlet.ownerEmail || '').trim().slice(0, 160),
          displayName: input.outlet.ownerName.trim().slice(0, 120),
          role: 'outlet_owner',
          outletId,
          phone: (input.ownerPhone || input.outlet.contact || '').trim().slice(0, 32),
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const ownerEmpId = makeDocId('EMP');
      batch.set(doc(db, 'employees', ownerEmpId), {
        employeeCode: sanitizeCode(`OWN-${cleanedCode}`).slice(0, 32),
        outletId,
        userId: ownerUid,
        fullName: input.outlet.ownerName.trim().slice(0, 120),
        role: 'outlet_owner',
        designation: 'Outlet Owner',
        phone: (input.ownerPhone || input.outlet.contact || '+8801700000000').trim().slice(0, 32),
        email: (input.outlet.ownerEmail || input.outlet.email).trim().slice(0, 160),
        nidMasked: '',
        joiningDate: today,
        status: 'active',
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (input.createManagerEmployeeRecord && input.outlet.managerName.trim().length >= 2) {
      const mgrEmpId = makeDocId('EMP');
      batch.set(doc(db, 'employees', mgrEmpId), {
        employeeCode: sanitizeCode(`MGR-${cleanedCode}`).slice(0, 32),
        outletId,
        userId: (input.outlet.managerUid || '').slice(0, 128),
        fullName: input.outlet.managerName.trim().slice(0, 120),
        role: 'outlet_manager',
        designation: 'Outlet Manager',
        phone: input.outlet.contact.trim().slice(0, 32),
        email: (input.outlet.managerEmail || input.outlet.email).trim().slice(0, 160),
        nidMasked: '',
        joiningDate: today,
        status: 'active',
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const notifId = makeDocId('NOTIF');
    batch.set(doc(db, 'notifications', notifId), {
      outletId,
      targetRole: 'outlet_owner',
      title: `Outlet Activated: ${input.outlet.name.trim()}`,
      message: `Outlet ${cleanedCode} (${input.outlet.district}, ${input.outlet.upazila}) was provisioned by Super Admin.`,
      category: 'system',
      isRead: false,
      createdByUid: profile.uid,
      createdAt: serverTimestamp(),
    });

    const audOutletId = makeDocId('AUD');
    batch.set(doc(db, 'audit_logs', audOutletId), {
      outletId,
      actorUid: profile.uid,
      actorName: profile.displayName,
      actorEmail: profile.email,
      actorRole: profile.role,
      action: 'CREATE_OUTLET',
      targetCollection: 'outlets',
      targetId: outletId,
      details: `Created outlet ${input.outlet.name.trim()} (${cleanedCode}) in ${input.outlet.district}, ${input.outlet.upazila}`.slice(0, 400),
      createdAt: serverTimestamp(),
    });

    const audOwnerId = makeDocId('AUD');
    batch.set(doc(db, 'audit_logs', audOwnerId), {
      outletId,
      actorUid: profile.uid,
      actorName: profile.displayName,
      actorEmail: profile.email,
      actorRole: profile.role,
      action: 'ASSIGN_OUTLET_OWNER',
      targetCollection: 'outlets',
      targetId: outletId,
      details: `Assigned Outlet Owner ${input.outlet.ownerName.trim()}${
        input.outlet.ownerEmail ? ` (${input.outlet.ownerEmail.trim()})` : ''
      } · mode=${input.ownerProvisionMode}`.slice(0, 400),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { outletId, ownerUid: ownerUid || undefined, verificationEmailSent };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function assignOutletOwner(
  profile: UserProfile,
  input: AssignOutletOwnerInput
): Promise<{ ownerUid?: string; verificationEmailSent: boolean }> {
  const perm = validateOutletCreationPermission(profile);
  if (!perm.ok) {
    throw new Error(perm.error);
  }

  let ownerUid = input.existingUserUid?.trim() || '';
  let verificationEmailSent = false;

  if (input.mode === 'create_account') {
    const provisioned = await provisionAuthLoginAccount({
      email: input.ownerEmail,
      password: input.password || '',
      displayName: input.ownerName,
    });
    ownerUid = provisioned.uid;
    verificationEmailSent = provisioned.verificationEmailSent;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'outlets', input.outlet.id), {
      ownerName: input.ownerName.trim().slice(0, 120),
      ownerEmail: input.ownerEmail.trim().slice(0, 160),
      ownerUid: ownerUid.slice(0, 128),
      updatedAt: serverTimestamp(),
    });

    if (ownerUid) {
      const existingUserSnap = await getDoc(doc(db, 'users', ownerUid));
      if (existingUserSnap.exists()) {
        batch.update(doc(db, 'users', ownerUid), {
          displayName: input.ownerName.trim().slice(0, 120),
          role: 'outlet_owner',
          outletId: input.outlet.id,
          phone: (input.ownerPhone || input.outlet.contact || '').trim().slice(0, 32),
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'users', ownerUid), {
          uid: ownerUid,
          email: input.ownerEmail.trim().slice(0, 160),
          displayName: input.ownerName.trim().slice(0, 120),
          role: 'outlet_owner',
          outletId: input.outlet.id,
          phone: (input.ownerPhone || input.outlet.contact || '').trim().slice(0, 32),
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const audId = makeDocId('AUD');
    batch.set(doc(db, 'audit_logs', audId), {
      outletId: input.outlet.id,
      actorUid: profile.uid,
      actorName: profile.displayName,
      actorEmail: profile.email,
      actorRole: profile.role,
      action: 'ASSIGN_OUTLET_OWNER',
      targetCollection: 'outlets',
      targetId: input.outlet.id,
      details: `Assigned Outlet Owner ${input.ownerName.trim()} (${input.ownerEmail.trim()}) to ${input.outlet.outletCode}`.slice(0, 400),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { ownerUid: ownerUid || undefined, verificationEmailSent };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `outlets/${input.outlet.id}`);
  }
}

export async function assignOutletStaffMember(
  profile: UserProfile,
  input: AssignOutletStaffInput
): Promise<{ employeeId: string; userUid?: string; verificationEmailSent: boolean }> {
  const canManageStaff =
    profile.role === 'super_admin' ||
    ((profile.role === 'outlet_owner' || profile.role === 'outlet_manager') &&
      profile.outletId === input.outlet.id);
  if (!canManageStaff) {
    throw new Error('Unauthorized: You do not have permission to assign staff for this outlet.');
  }

  let userUid = input.existingUserUid?.trim() || '';
  let verificationEmailSent = false;

  if (input.createAuthAccount) {
    if (profile.role !== 'super_admin') {
      throw new Error('Only Super Admin can provision new login accounts.');
    }
    const provisioned = await provisionAuthLoginAccount({
      email: input.email,
      password: input.password || '',
      displayName: input.fullName,
    });
    userUid = provisioned.uid;
    verificationEmailSent = provisioned.verificationEmailSent;
  }

  const employeeId = makeDocId('EMP');
  const employeeCode = sanitizeCode(
    `${input.role === 'outlet_manager' ? 'MGR' : 'EMP'}-${input.outlet.outletCode.slice(-3)}-${Date.now().toString().slice(-3)}`
  ).slice(0, 32);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'employees', employeeId), {
      employeeCode,
      outletId: input.outlet.id,
      userId: userUid.slice(0, 128),
      fullName: input.fullName.trim().slice(0, 120),
      role: input.role,
      designation: input.designation.trim().slice(0, 80),
      phone: input.phone.trim().slice(0, 32),
      email: input.email.trim().slice(0, 160),
      nidMasked: (input.nidMasked || '').trim().slice(0, 32),
      joiningDate: input.joiningDate.slice(0, 20),
      status: 'active',
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.role === 'outlet_manager') {
      batch.update(doc(db, 'outlets', input.outlet.id), {
        managerName: input.fullName.trim().slice(0, 120),
        managerEmail: input.email.trim().slice(0, 160),
        managerUid: userUid.slice(0, 128),
        updatedAt: serverTimestamp(),
      });
    }

    if (userUid && profile.role === 'super_admin') {
      const existingUserSnap = await getDoc(doc(db, 'users', userUid));
      if (existingUserSnap.exists()) {
        batch.update(doc(db, 'users', userUid), {
          displayName: input.fullName.trim().slice(0, 120),
          role: input.role,
          outletId: input.outlet.id,
          phone: input.phone.trim().slice(0, 32),
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'users', userUid), {
          uid: userUid,
          email: input.email.trim().slice(0, 160),
          displayName: input.fullName.trim().slice(0, 120),
          role: input.role,
          outletId: input.outlet.id,
          phone: input.phone.trim().slice(0, 32),
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const audId = makeDocId('AUD');
    batch.set(doc(db, 'audit_logs', audId), {
      outletId: input.outlet.id,
      actorUid: profile.uid,
      actorName: profile.displayName,
      actorEmail: profile.email,
      actorRole: profile.role,
      action: input.role === 'outlet_manager' ? 'ASSIGN_OUTLET_MANAGER' : 'CREATE_EMPLOYEE',
      targetCollection: 'employees',
      targetId: employeeId,
      details: `Assigned ${input.fullName.trim()} as ${input.role === 'outlet_manager' ? 'Outlet Manager' : 'Employee'} for ${input.outlet.outletCode}`.slice(0, 400),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { employeeId, userUid: userUid || undefined, verificationEmailSent };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `employees/${employeeId}`);
  }
}

export async function saveOutlet(
  profile: UserProfile,
  outlet: Omit<Outlet, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || sanitizeCode(outlet.outletCode);
  const path = `outlets/${id}`;
  try {
    if (existingId) {
      if (profile.role === 'super_admin') {
        await updateDoc(doc(db, 'outlets', existingId), {
          outletCode: sanitizeCode(outlet.outletCode).slice(0, 32),
          name: outlet.name.trim().slice(0, 120),
          ownerName: outlet.ownerName.trim().slice(0, 120),
          ownerEmail: (outlet.ownerEmail || '').trim().slice(0, 160),
          ownerUid: (outlet.ownerUid || '').trim().slice(0, 128),
          managerName: outlet.managerName.trim().slice(0, 120),
          managerEmail: (outlet.managerEmail || '').trim().slice(0, 160),
          managerUid: (outlet.managerUid || '').trim().slice(0, 128),
          district: outlet.district.trim().slice(0, 64),
          upazila: outlet.upazila.trim().slice(0, 64),
          address: outlet.address.trim().slice(0, 240),
          contact: outlet.contact.trim().slice(0, 32),
          email: outlet.email.trim().slice(0, 160),
          status: outlet.status,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'outlets', existingId), {
          managerName: outlet.managerName.trim().slice(0, 120),
          managerEmail: (outlet.managerEmail || '').trim().slice(0, 160),
          managerUid: (outlet.managerUid || '').trim().slice(0, 128),
          contact: outlet.contact.trim().slice(0, 32),
          email: outlet.email.trim().slice(0, 160),
          address: outlet.address.trim().slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      }
      await writeAuditLog(profile, existingId, 'UPDATE_OUTLET', 'outlets', existingId, `Updated outlet ${outlet.name} (${outlet.district})`);
      return existingId;
    } else {
      const perm = validateOutletCreationPermission(profile);
      if (!perm.ok) {
        throw new Error(perm.error);
      }
      await setDoc(doc(db, 'outlets', id), {
        outletCode: sanitizeCode(outlet.outletCode).slice(0, 32),
        name: outlet.name.trim().slice(0, 120),
        ownerName: outlet.ownerName.trim().slice(0, 120),
        ownerEmail: (outlet.ownerEmail || '').trim().slice(0, 160),
        ownerUid: (outlet.ownerUid || '').trim().slice(0, 128),
        managerName: outlet.managerName.trim().slice(0, 120),
        managerEmail: (outlet.managerEmail || '').trim().slice(0, 160),
        managerUid: (outlet.managerUid || '').trim().slice(0, 128),
        district: outlet.district.trim().slice(0, 64),
        upazila: outlet.upazila.trim().slice(0, 64),
        address: outlet.address.trim().slice(0, 240),
        contact: outlet.contact.trim().slice(0, 32),
        email: outlet.email.trim().slice(0, 160),
        status: outlet.status,
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(profile, id, 'CREATE_OUTLET', 'outlets', id, `Created outlet ${outlet.name} (${outlet.district})`);
      return id;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleOutletStatus(profile: UserProfile, outlet: Outlet): Promise<void> {
  const perm = validateOutletCreationPermission(profile);
  if (!perm.ok) {
    throw new Error(perm.error);
  }
  const nextStatus = outlet.status === 'active' ? 'suspended' : 'active';
  const actionName = nextStatus === 'active' ? 'ACTIVATE_OUTLET' : 'DEACTIVATE_OUTLET';
  try {
    await updateDoc(doc(db, 'outlets', outlet.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      profile,
      outlet.id,
      actionName,
      'outlets',
      outlet.id,
      `${nextStatus === 'active' ? 'Activated' : 'Deactivated'} outlet ${outlet.name} (${outlet.outletCode})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `outlets/${outlet.id}`);
  }
}

export async function saveEmployee(
  profile: UserProfile,
  emp: Omit<Employee, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('EMP');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'employees', existingId), { ...emp, updatedAt: serverTimestamp() });
      await writeAuditLog(profile, emp.outletId, 'UPDATE_EMPLOYEE', 'employees', existingId, `Updated employee ${emp.fullName}`);
    } else {
      await setDoc(doc(db, 'employees', id), {
        ...emp,
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(profile, emp.outletId, 'CREATE_EMPLOYEE', 'employees', id, `Added employee ${emp.fullName} (${emp.role})`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `employees/${id}`);
  }
}

export async function updateUserAccess(
  actor: UserProfile,
  targetUser: UserProfile,
  updates: Pick<UserProfile, 'role' | 'outletId' | 'status'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: updates.role,
      outletId: updates.outletId,
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      updates.outletId || 'ALL',
      'UPDATE_USER_ACCESS',
      'users',
      targetUser.uid,
      `Set ${targetUser.email} role=${updates.role}, outlet=${updates.outletId}, status=${updates.status}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function saveCustomerAndKyc(
  profile: UserProfile,
  customer: Omit<Customer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  kyc?: Omit<KycRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const cusId = makeDocId('CUS');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'customers', cusId), {
      ...customer,
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (kyc) {
      const kycId = makeDocId('KYC');
      batch.set(doc(db, 'kyc_records', kycId), {
        ...kyc,
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAuditLog(profile, customer.outletId, 'REGISTER_CUSTOMER_KYC', 'customers', cusId, `Registered ${customer.fullName} (${customer.customerRef})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'customers');
  }
}

export async function updateKycStatus(
  profile: UserProfile,
  kyc: KycRecord,
  verificationStatus: KycRecord['verificationStatus'],
  remarks: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'kyc_records', kyc.id), {
      verificationStatus,
      verifiedBy: profile.displayName,
      remarks: remarks.slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(profile, kyc.outletId, 'KYC_STATUS_UPDATE', 'kyc_records', kyc.id, `KYC ${kyc.kycRef} -> ${verificationStatus}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `kyc_records/${kyc.id}`);
  }
}

export async function checkInAttendance(
  profile: UserProfile,
  payload: {
    outletId: string;
    employeeId: string;
    employeeName: string;
    status: 'present' | 'late';
    gpsConsent: boolean;
    latitude?: number;
    longitude?: number;
    remarks?: string;
    selfieFile?: File | null;
  }
): Promise<void> {
  const id = makeDocId('ATT');
  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  const checkInTime = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  let selfieUrl = '';
  if (payload.selfieFile) {
    try {
      const storageRef = ref(storage, `outlets/${payload.outletId}/attendance/${profile.uid}/${id}-${payload.selfieFile.name}`);
      await uploadBytes(storageRef, payload.selfieFile);
      selfieUrl = await getDownloadURL(storageRef);
    } catch {
      // Storage bucket rules may need manual console deploy; record attendance cleanly without blocking
      selfieUrl = '';
    }
  }

  try {
    const docData: Record<string, unknown> = {
      outletId: payload.outletId,
      employeeId: payload.employeeId,
      employeeName: payload.employeeName,
      userId: profile.uid,
      dateKey,
      checkInTime,
      status: payload.status,
      selfieUrl,
      gpsConsent: payload.gpsConsent,
      remarks: (payload.remarks || '').slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof payload.latitude === 'number') docData.latitude = payload.latitude;
    if (typeof payload.longitude === 'number') docData.longitude = payload.longitude;

    await setDoc(doc(db, 'attendance', id), docData);
    await writeAuditLog(profile, payload.outletId, 'ATTENDANCE_CHECK_IN', 'attendance', id, `${payload.employeeName} checked in at ${checkInTime}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `attendance/${id}`);
  }
}

export async function checkOutAttendance(profile: UserProfile, record: AttendanceRecord): Promise<void> {
  const checkOutTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  try {
    await updateDoc(doc(db, 'attendance', record.id), {
      checkOutTime,
      status: 'checked_out',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(profile, record.outletId, 'ATTENDANCE_CHECK_OUT', 'attendance', record.id, `${record.employeeName} checked out at ${checkOutTime}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `attendance/${record.id}`);
  }
}

export async function submitLeaveRequest(
  profile: UserProfile,
  req: Omit<LeaveRequest, 'id' | 'userId' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = makeDocId('LEV');
  try {
    await setDoc(doc(db, 'leave_requests', id), {
      ...req,
      userId: profile.uid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(profile, req.outletId, 'SUBMIT_LEAVE_REQUEST', 'leave_requests', id, `${req.employeeName} requested ${req.daysCount}d ${req.leaveType}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leave_requests/${id}`);
  }
}

export async function reviewLeaveRequest(
  profile: UserProfile,
  leave: LeaveRequest,
  status: 'approved' | 'rejected',
  reviewRemarks: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'leave_requests', leave.id), {
      status,
      reviewedBy: profile.displayName,
      reviewRemarks: reviewRemarks.slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(profile, leave.outletId, 'REVIEW_LEAVE_REQUEST', 'leave_requests', leave.id, `${status} leave for ${leave.employeeName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${leave.id}`);
  }
}

export async function createRemittance(
  profile: UserProfile,
  rem: Omit<RemittanceRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = makeDocId('REM');
  try {
    await setDoc(doc(db, 'remittances', id), {
      ...rem,
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(profile, rem.outletId, 'CREATE_REMITTANCE', 'remittances', id, `${rem.remittanceRef} BDT ${rem.amountBDT} via ${rem.exchangeChannel}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `remittances/${id}`);
  }
}

export async function updateRemittanceStatus(
  profile: UserProfile,
  rem: RemittanceRecord,
  status: RemittanceRecord['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'remittances', rem.id), {
      status,
      handledBy: profile.displayName,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(profile, rem.outletId, 'UPDATE_REMITTANCE_STATUS', 'remittances', rem.id, `${rem.remittanceRef} -> ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `remittances/${rem.id}`);
  }
}

export async function receiveAtmCard(
  profile: UserProfile,
  card: Omit<AtmCard, 'id' | 'lastUpdatedBy' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const cardId = makeDocId('CARD');
  const movId = makeDocId('MOV');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'atm_cards', cardId), {
      ...card,
      previousOutletId: '',
      pendingTransferId: '',
      lastUpdatedBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'atm_card_movements', movId), {
      cardId,
      cardRef: card.cardRef,
      outletId: card.currentOutletId,
      action: 'RECEIVED_IN_STOCK',
      actorUid: profile.uid,
      actorName: profile.displayName,
      remarks: card.remarks || 'Received at outlet vault',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog(profile, card.currentOutletId, 'RECEIVE_ATM_CARD', 'atm_cards', cardId, `Received ${card.cardRef} (${card.maskedCardRef})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `atm_cards/${cardId}`);
  }
}

export async function updateAtmCardDetails(
  profile: UserProfile,
  card: AtmCard,
  updates: {
    status: AtmCardStatus;
    customerRef: string;
    customerName: string;
    responsibleEmployee: string;
    remarks: string;
  }
): Promise<void> {
  const movId = makeDocId('MOV');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'atm_cards', card.id), {
      status: updates.status,
      customerRef: updates.customerRef.slice(0, 40),
      customerName: updates.customerName.slice(0, 120),
      responsibleEmployee: updates.responsibleEmployee.slice(0, 120),
      remarks: updates.remarks.slice(0, 300),
      lastUpdatedBy: profile.uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'atm_card_movements', movId), {
      cardId: card.id,
      cardRef: card.cardRef,
      outletId: card.currentOutletId,
      action: `STATUS_${updates.status.toUpperCase()}`,
      actorUid: profile.uid,
      actorName: profile.displayName,
      remarks: updates.remarks || `Status changed to ${updates.status}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog(profile, card.currentOutletId, 'UPDATE_ATM_CARD', 'atm_cards', card.id, `${card.cardRef} -> ${updates.status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `atm_cards/${card.id}`);
  }
}

export async function initiateAtmCardTransferTx(
  profile: UserProfile,
  card: AtmCard,
  toOutletId: string,
  remarks: string
): Promise<void> {
  const transferId = makeDocId('TRF');
  const movId = makeDocId('MOV');
  const notifId = makeDocId('NOTIF');
  const transferRef = `TRF-${Date.now().toString().slice(-6)}`;

  try {
    await runTransaction(db, async (tx) => {
      const cardRef = doc(db, 'atm_cards', card.id);
      const snap = await tx.get(cardRef);
      if (!snap.exists()) throw new Error('Card record no longer exists.');
      const liveCard = snap.data() as AtmCard;

      if (liveCard.status === 'pending_transfer' || liveCard.pendingTransferId) {
        throw new Error('Duplicate transfer blocked: card already has a pending transfer.');
      }
      if (liveCard.status === 'delivered' || liveCard.status === 'lost' || liveCard.status === 'damaged') {
        throw new Error(`Cannot transfer card in status "${liveCard.status}".`);
      }

      tx.set(doc(db, 'atm_card_transfers', transferId), {
        transferRef,
        cardId: card.id,
        cardRef: liveCard.cardRef,
        maskedCardRef: liveCard.maskedCardRef,
        fromOutletId: liveCard.currentOutletId,
        toOutletId,
        senderUid: profile.uid,
        senderName: profile.displayName,
        transferDate: new Date().toISOString().slice(0, 10),
        remarks: remarks.slice(0, 300),
        status: 'pending_confirmation',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Card remains at fromOutletId until receiving outlet confirms
      tx.update(cardRef, {
        status: 'pending_transfer',
        pendingTransferId: transferId,
        remarks: `Transfer initiated to ${toOutletId}: ${remarks}`.slice(0, 300),
        lastUpdatedBy: profile.uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'atm_card_movements', movId), {
        cardId: card.id,
        cardRef: liveCard.cardRef,
        outletId: liveCard.currentOutletId,
        fromOutletId: liveCard.currentOutletId,
        toOutletId,
        action: 'TRANSFER_INITIATED',
        actorUid: profile.uid,
        actorName: profile.displayName,
        remarks: remarks.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'notifications', notifId), {
        outletId: toOutletId,
        targetRole: 'outlet_manager',
        title: `Incoming ATM Card Transfer: ${liveCard.cardRef}`,
        message: `${liveCard.cardRef} (${liveCard.maskedCardRef}) dispatched from ${liveCard.currentOutletId}. Confirm receipt to add to stock.`,
        category: 'transfer',
        isRead: false,
        createdByUid: profile.uid,
        createdAt: serverTimestamp(),
      });
    });

    await writeAuditLog(profile, card.currentOutletId, 'INITIATE_CARD_TRANSFER', 'atm_card_transfers', transferId, `Transferred ${card.cardRef} to ${toOutletId} (pending confirmation)`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `atm_card_transfers/${transferId}`);
  }
}

export async function confirmAtmCardTransferTx(
  profile: UserProfile,
  transfer: AtmCardTransfer,
  remarks: string
): Promise<void> {
  const movId = makeDocId('MOV');
  try {
    await runTransaction(db, async (tx) => {
      const trRef = doc(db, 'atm_card_transfers', transfer.id);
      const cardRef = doc(db, 'atm_cards', transfer.cardId);
      const [trSnap, cardSnap] = await Promise.all([tx.get(trRef), tx.get(cardRef)]);

      if (!trSnap.exists() || !cardSnap.exists()) {
        throw new Error('Transfer or card document not found.');
      }
      const liveTr = trSnap.data() as AtmCardTransfer;
      if (liveTr.status !== 'pending_confirmation') {
        throw new Error('Transfer has already been processed.');
      }

      tx.update(trRef, {
        status: 'confirmed',
        receiverUid: profile.uid,
        receiverName: profile.displayName,
        remarks: remarks || liveTr.remarks || 'Receipt confirmed',
        updatedAt: serverTimestamp(),
      });

      tx.update(cardRef, {
        currentOutletId: liveTr.toOutletId,
        previousOutletId: liveTr.fromOutletId,
        pendingTransferId: '',
        status: 'in_stock',
        responsibleEmployee: profile.displayName,
        remarks: `Confirmed at ${liveTr.toOutletId} by ${profile.displayName}`.slice(0, 300),
        lastUpdatedBy: profile.uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'atm_card_movements', movId), {
        cardId: transfer.cardId,
        cardRef: transfer.cardRef,
        outletId: liveTr.toOutletId,
        fromOutletId: liveTr.fromOutletId,
        toOutletId: liveTr.toOutletId,
        action: 'TRANSFER_CONFIRMED_IN_STOCK',
        actorUid: profile.uid,
        actorName: profile.displayName,
        remarks: remarks || `Received from ${liveTr.fromOutletId}`,
        createdAt: serverTimestamp(),
      });
    });

    await writeAuditLog(profile, transfer.toOutletId, 'CONFIRM_CARD_TRANSFER', 'atm_card_transfers', transfer.id, `Confirmed receipt of ${transfer.cardRef} into ${transfer.toOutletId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `atm_card_transfers/${transfer.id}`);
  }
}

export async function cancelAtmCardTransferTx(
  profile: UserProfile,
  transfer: AtmCardTransfer,
  reason: string
): Promise<void> {
  const movId = makeDocId('MOV');
  try {
    await runTransaction(db, async (tx) => {
      const trRef = doc(db, 'atm_card_transfers', transfer.id);
      const cardRef = doc(db, 'atm_cards', transfer.cardId);
      const trSnap = await tx.get(trRef);
      if (!trSnap.exists() || trSnap.data().status !== 'pending_confirmation') {
        throw new Error('Only pending transfers can be cancelled.');
      }

      tx.update(trRef, {
        status: 'cancelled',
        remarks: reason.slice(0, 300),
        updatedAt: serverTimestamp(),
      });

      tx.update(cardRef, {
        status: 'in_stock',
        pendingTransferId: '',
        remarks: `Transfer cancelled: ${reason}`.slice(0, 300),
        lastUpdatedBy: profile.uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'atm_card_movements', movId), {
        cardId: transfer.cardId,
        cardRef: transfer.cardRef,
        outletId: transfer.fromOutletId,
        action: 'TRANSFER_CANCELLED',
        actorUid: profile.uid,
        actorName: profile.displayName,
        remarks: reason.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    });

    await writeAuditLog(profile, transfer.fromOutletId, 'CANCEL_CARD_TRANSFER', 'atm_card_transfers', transfer.id, `Cancelled transfer for ${transfer.cardRef}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `atm_card_transfers/${transfer.id}`);
  }
}

export async function deliverAtmCardTx(
  profile: UserProfile,
  card: AtmCard,
  payload: {
    customerRef: string;
    customerName: string;
    recipientSignatureName: string;
    remarks: string;
  }
): Promise<void> {
  const deliveryId = makeDocId('DEL');
  const movId = makeDocId('MOV');
  const deliveryRef = `DEL-${Date.now().toString().slice(-6)}`;

  try {
    await runTransaction(db, async (tx) => {
      const cardDocRef = doc(db, 'atm_cards', card.id);
      const snap = await tx.get(cardDocRef);
      if (!snap.exists()) throw new Error('Card not found.');
      const liveCard = snap.data() as AtmCard;

      if (liveCard.status === 'delivered') {
        throw new Error('Double delivery blocked: card is already delivered.');
      }
      if (liveCard.status === 'pending_transfer' || liveCard.status === 'lost' || liveCard.status === 'damaged') {
        throw new Error(`Card cannot be delivered while status is "${liveCard.status}".`);
      }

      tx.set(doc(db, 'atm_card_deliveries', deliveryId), {
        deliveryRef,
        cardId: card.id,
        cardRef: liveCard.cardRef,
        maskedCardRef: liveCard.maskedCardRef,
        outletId: liveCard.currentOutletId,
        customerRef: payload.customerRef.slice(0, 40),
        customerName: payload.customerName.slice(0, 120),
        deliveredByUid: profile.uid,
        deliveredByName: profile.displayName,
        recipientSignatureName: payload.recipientSignatureName.slice(0, 120),
        deliveryDate: new Date().toISOString().slice(0, 10),
        remarks: payload.remarks.slice(0, 300),
        status: 'delivered',
        createdAt: serverTimestamp(),
      });

      tx.update(cardDocRef, {
        status: 'delivered',
        customerRef: payload.customerRef.slice(0, 40),
        customerName: payload.customerName.slice(0, 120),
        remarks: `Delivered to ${payload.customerName} (${deliveryRef})`.slice(0, 300),
        lastUpdatedBy: profile.uid,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'atm_card_movements', movId), {
        cardId: card.id,
        cardRef: liveCard.cardRef,
        outletId: liveCard.currentOutletId,
        action: 'DELIVERED_TO_CUSTOMER',
        actorUid: profile.uid,
        actorName: profile.displayName,
        remarks: `Signed by ${payload.recipientSignatureName} (${payload.customerRef})`,
        createdAt: serverTimestamp(),
      });
    });

    await writeAuditLog(profile, card.currentOutletId, 'DELIVER_ATM_CARD', 'atm_card_deliveries', deliveryId, `Delivered ${card.cardRef} to ${payload.customerName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `atm_card_deliveries/${deliveryId}`);
  }
}

export async function uploadOperationalDocument(
  profile: UserProfile,
  payload: {
    outletId: string;
    title: string;
    category: DocumentRecord['category'];
    file: File;
  }
): Promise<void> {
  const id = makeDocId('DOC');
  const storagePath = `outlets/${payload.outletId}/documents/${id}-${payload.file.name}`;
  let downloadUrl = '';
  try {
    const fileRef = ref(storage, storagePath);
    await uploadBytes(fileRef, payload.file);
    downloadUrl = await getDownloadURL(fileRef);
  } catch {
    throw new Error('Firebase Storage upload failed. Verify storage.rules are deployed in Firebase Console.');
  }

  try {
    await setDoc(doc(db, 'documents', id), {
      outletId: payload.outletId,
      title: payload.title.slice(0, 140),
      category: payload.category,
      fileName: payload.file.name.slice(0, 180),
      fileType: payload.file.type || 'application/octet-stream',
      fileSizeBytes: payload.file.size,
      storagePath,
      downloadUrl,
      uploadedByUid: profile.uid,
      uploadedByName: profile.displayName,
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(profile, payload.outletId, 'UPLOAD_DOCUMENT', 'documents', id, `Uploaded ${payload.title} (${payload.file.name})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `documents/${id}`);
  }
}

export async function saveReportRecord(
  profile: UserProfile,
  report: Omit<ReportRecord, 'id' | 'generatedByUid' | 'generatedByName' | 'createdAt'>
): Promise<void> {
  const id = makeDocId('RPT');
  try {
    await setDoc(doc(db, 'reports', id), {
      ...report,
      generatedByUid: profile.uid,
      generatedByName: profile.displayName,
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(profile, report.outletId, 'GENERATE_REPORT', 'reports', id, `Generated ${report.periodType} ${report.reportModule} report`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function saveBrandingSettings(
  profile: UserProfile,
  payload: {
    logoMode: BrandingSetting['logoMode'];
    tagline: string;
    logoFile?: File | null;
    currentLogoUrl?: string;
  }
): Promise<BrandingSetting> {
  let authorizedLogoUrl = payload.currentLogoUrl || '';
  if (payload.logoMode === 'attached') {
    authorizedLogoUrl = '/assets/aistudio/1797265963849_673a55b6.jpg';
  } else if (payload.logoMode === 'none') {
    authorizedLogoUrl = '';
  } else if (payload.logoMode === 'custom_upload' && payload.logoFile) {
    const fileRef = ref(storage, `branding/${Date.now()}-${payload.logoFile.name}`);
    await uploadBytes(fileRef, payload.logoFile);
    authorizedLogoUrl = await getDownloadURL(fileRef);
  }

  try {
    await setDoc(doc(db, 'settings', 'branding'), {
      authorizedLogoUrl,
      logoMode: payload.logoMode,
      tagline: payload.tagline.slice(0, 140),
      updatedByUid: profile.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(profile, 'ALL', 'UPDATE_BRANDING', 'settings', 'branding', `Logo mode: ${payload.logoMode}`);
    return {
      authorizedLogoUrl,
      logoMode: payload.logoMode,
      tagline: payload.tagline,
      updatedByUid: profile.uid,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/branding');
  }
}

export async function seedDemoWorkspaceToFirestore(profile: UserProfile): Promise<void> {
  try {
    const existingOutlets = await getDocs(query(collection(db, 'outlets'), limit(1)));
    if (!existingOutlets.empty) {
      throw new Error('Workspace already has outlets in Cloud Firestore.');
    }

    const batch = writeBatch(db);
    const today = new Date().toISOString().slice(0, 10);

    const outlets = [
      {
        id: 'OUTLET-DHK-01',
        outletCode: 'DBBL-DHK-001',
        name: 'Mirpur 10 Agent Point',
        ownerName: 'Md. Shafiqul Islam',
        managerName: 'Karim Uddin',
        district: 'Dhaka',
        upazila: 'Mirpur',
        address: 'Plot 14, Section 10, Mirpur Main Road, Dhaka 1216',
        contact: '+8801711-204510',
        email: 'mirpur10.agent@example.com',
        status: 'active',
      },
      {
        id: 'OUTLET-CTG-02',
        outletCode: 'DBBL-CTG-002',
        name: 'Agrabad Commercial Outlet',
        ownerName: 'Tasnim Akter',
        managerName: 'Mahmudul Hasan',
        district: 'Chattogram',
        upazila: 'Double Mooring',
        address: 'House 22, Sheikh Mujib Road, Agrabad, Chattogram',
        contact: '+8801819-334210',
        email: 'agrabad.agent@example.com',
        status: 'active',
      },
      {
        id: 'OUTLET-SYL-03',
        outletCode: 'DBBL-SYL-003',
        name: 'Zindabazar Remittance Hub',
        ownerName: 'Foysal Ahmed',
        managerName: 'Nusrat Jahan',
        district: 'Sylhet',
        upazila: 'Sylhet Sadar',
        address: 'Al-Hamra Arcade Level 2, Zindabazar, Sylhet',
        contact: '+8801911-784512',
        email: 'zindabazar.agent@example.com',
        status: 'active',
      },
    ];

    for (const o of outlets) {
      const { id, ...rest } = o;
      batch.set(doc(db, 'outlets', id), {
        ...rest,
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'employees', 'EMP-101'), {
      employeeCode: 'EMP-DHK-101',
      outletId: 'OUTLET-DHK-01',
      fullName: 'Karim Uddin',
      role: 'outlet_manager',
      designation: 'Outlet Operations Manager',
      phone: '+8801712-901234',
      email: 'karim.mirpur@example.com',
      nidMasked: '******4521',
      joiningDate: '2024-03-15',
      status: 'active',
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'customers', 'CUS-1001'), {
      customerRef: 'CUS-DHK-1001',
      outletId: 'OUTLET-DHK-01',
      fullName: 'Fatema Begum',
      phone: '+8801722-331144',
      nidMasked: '******7741',
      accountRefMasked: 'AC-XXXX-4012',
      address: 'Mirpur 11, Dhaka',
      district: 'Dhaka',
      upazila: 'Mirpur',
      status: 'active',
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'kyc_records', 'KYC-001'), {
      kycRef: 'KYC-2026-001',
      customerRef: 'CUS-DHK-1001',
      customerName: 'Fatema Begum',
      outletId: 'OUTLET-DHK-01',
      documentType: 'NID',
      nidLast4: '7741',
      verificationStatus: 'verified',
      riskLevel: 'low',
      verifiedBy: profile.displayName,
      remarks: 'Initial verified KYC entry',
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'remittances', 'REM-001'), {
      remittanceRef: 'REM-2026-8801',
      outletId: 'OUTLET-SYL-03',
      senderName: 'Tariqul Islam',
      senderCountry: 'United Kingdom',
      beneficiaryName: 'Abdul Karim Chowdhury',
      beneficiaryPhone: '+8801922-665544',
      customerRef: 'CUS-SYL-3001',
      amountBDT: 185000,
      exchangeChannel: 'Western Union',
      pinRefMasked: '****9421',
      status: 'disbursed',
      handledBy: profile.displayName,
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'atm_cards', 'CARD-001'), {
      cardRef: 'CARD-2026-0001',
      maskedCardRef: 'XXXX-XXXX-XXXX-4821',
      customerRef: 'CUS-DHK-1001',
      customerName: 'Fatema Begum',
      currentOutletId: 'OUTLET-DHK-01',
      previousOutletId: '',
      pendingTransferId: '',
      receivedDate: today,
      status: 'ready_for_delivery',
      responsibleEmployee: 'Karim Uddin',
      remarks: 'Starter inventory batch',
      lastUpdatedBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'atm_cards', 'CARD-004'), {
      cardRef: 'CARD-2026-0004',
      maskedCardRef: 'XXXX-XXXX-XXXX-6520',
      customerRef: '',
      customerName: '',
      currentOutletId: 'OUTLET-SYL-03',
      previousOutletId: '',
      pendingTransferId: '',
      receivedDate: today,
      status: 'in_stock',
      responsibleEmployee: 'Nusrat Jahan',
      remarks: 'Vault stock',
      lastUpdatedBy: profile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAuditLog(profile, 'ALL', 'SEED_STARTER_WORKSPACE', 'outlets', 'ALL', 'Initialized starter Bangladesh agent outlets and sample records');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'outlets');
  }
}
