import React, { useState } from 'react';
import { Upload, ShieldCheck, BookOpen, CheckCircle2, Lock, Smartphone, ExternalLink } from 'lucide-react';
import type { BrandingSetting, Language, UserProfile } from '../types';
import { firebaseProjectConfig } from '../firebase/config';
import { ATTACHED_AUTHORIZED_LOGO_PATH } from '../utils/domainRules';
import { BrandMark } from './BrandMark';
import { EnterpriseCard, StatusBadge } from './EnterprisePrimitives';

interface SettingsGuideViewProps {
  lang: Language;
  user: UserProfile;
  branding: BrandingSetting;
  onSaveBranding: (payload: {
    logoMode: BrandingSetting['logoMode'];
    tagline: string;
    logoFile?: File | null;
    currentLogoUrl?: string;
  }) => Promise<void>;
}

export const SettingsGuideView: React.FC<SettingsGuideViewProps> = ({
  lang,
  user,
  branding,
  onSaveBranding,
}) => {
  const [logoMode, setLogoMode] = useState<BrandingSetting['logoMode']>(branding.logoMode);
  const [tagline, setTagline] = useState(branding.tagline);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await onSaveBranding({
        logoMode,
        tagline: tagline.trim() || 'Smart Banking. Smarter Management.',
        logoFile,
        currentLogoUrl: branding.authorizedLogoUrl,
      });
      setNotice({ type: 'success', text: 'Branding settings saved cleanly.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update branding settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Authorized Logo Upload & Branding */}
      <EnterpriseCard className="lg:col-span-5 p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandMark
              branding={{
                ...branding,
                logoMode,
                authorizedLogoUrl:
                  logoMode === 'attached' ? ATTACHED_AUTHORIZED_LOGO_PATH : branding.authorizedLogoUrl,
              }}
              size="lg"
              surface="light"
            />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 truncate">
                {lang === 'en' ? 'Authorized Logo & Branding' : 'অনুমোদিত লোগো ও ব্র্যান্ডিং'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Preserves exact original proportions; never alters or fabricates the bank mark.
              </p>
            </div>
          </div>
        </div>

        {notice && (
          <div
            className={`p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-[#E31E24]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice.text}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label htmlFor="brand-mode" className="block font-semibold text-slate-700 mb-1.5">
              Logo Display Mode
            </label>
            <select
              id="brand-mode"
              disabled={user.role !== 'super_admin'}
              value={logoMode}
              onChange={(e) => setLogoMode(e.target.value as BrandingSetting['logoMode'])}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg bg-white text-slate-900 disabled:bg-slate-100 focus:outline-none focus:border-[#003B70]"
            >
              <option value="attached">Use Attached Authorized Logo File (Original)</option>
              <option value="custom_upload">Upload Authorized Logo File to Firebase Storage</option>
              <option value="none">Clean Platform Emblem Only (No external logo)</option>
            </select>
          </div>

          {logoMode === 'custom_upload' && (
            <div>
              <label htmlFor="brand-file" className="block font-semibold text-slate-700 mb-1.5">
                Upload PNG/JPG/WEBP Logo (Max 2MB)
              </label>
              <label className="flex items-center gap-2.5 px-3.5 py-3 border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
                <Upload className="w-4 h-4 text-[#003B70] shrink-0" />
                <span className="truncate text-slate-700 font-medium">
                  {logoFile ? logoFile.name : 'Choose authorized logo image'}
                </span>
                <input
                  id="brand-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={user.role !== 'super_admin'}
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>
          )}

          <div>
            <label htmlFor="brand-tagline" className="block font-semibold text-slate-700 mb-1.5">
              Platform Tagline
            </label>
            <input
              id="brand-tagline"
              type="text"
              disabled={user.role !== 'super_admin'}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 focus:outline-none focus:border-[#003B70]"
            />
          </div>

          {user.role === 'super_admin' ? (
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2.5 bg-[#003B70] hover:bg-[#00284D] text-white font-semibold rounded-lg transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Branding Settings'}
            </button>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
              <Lock className="w-3.5 h-3.5" />
              <span>Only Super Admin can modify institutional branding configuration.</span>
            </div>
          )}
        </form>
      </EnterpriseCard>

      {/* Right: Firebase Setup, Deployment & Admin Instructions */}
      <EnterpriseCard className="lg:col-span-7 p-6 space-y-5 text-xs text-slate-700 leading-relaxed">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#003B70]/10 text-[#003B70] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Firebase Architecture, Security Rules & Admin Guide
              </h2>
              <p className="text-[11px] text-slate-500">
                Production deployment reference and outlet governance checklist
              </p>
            </div>
          </div>
          <StatusBadge label="Cloud Firestore Connected" tone="emerald" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 border border-slate-200/90 rounded-xl font-mono-tabular text-[11px]">
          <div>
            <div className="text-slate-500 uppercase tracking-wider text-[10px]">Firebase Project ID</div>
            <div className="font-semibold text-slate-900 mt-0.5">{firebaseProjectConfig.projectId}</div>
          </div>
          <div>
            <div className="text-slate-500 uppercase tracking-wider text-[10px]">Firestore Database ID</div>
            <div className="font-semibold text-slate-900 mt-0.5 truncate">
              {firebaseProjectConfig.firestoreDatabaseId}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>1. Authentication & Super Admin Bootstrapping</span>
          </h3>
          <p className="text-slate-600">
            Google Sign-In is pre-provisioned. Signing in with{' '}
            <span className="font-mono-tabular font-semibold text-slate-900">
              nahid47567@gmail.com
            </span>{' '}
            automatically provisions the active Super Admin account. To enable Email/Password login
            and Password Reset, open Firebase Console &gt; Authentication &gt; Sign-in method and
            enable <strong>Email/Password</strong>.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold text-slate-900 text-xs">
            2. Firestore & Storage Security Rules Deployment
          </h3>
          <p className="text-slate-600">
            Hardened Firestore rules (<span className="font-mono-tabular">firestore.rules</span>) enforce
            outlet-level isolation, masked card format validation (
            <span className="font-mono-tabular">XXXX-XXXX-XXXX-1234</span>), atomic ATM transfer
            confirmation, single-delivery locking, and immutable audit logs. Deploy Firebase Storage
            rules (<span className="font-mono-tabular">storage.rules</span>) via Firebase CLI:
          </p>
          <pre className="p-3.5 bg-[#00284D] text-slate-100 rounded-xl overflow-x-auto text-[11px] font-mono-tabular">
            firebase deploy --only firestore:rules,storage
          </pre>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold text-slate-900 text-xs">3. Admin Operations Checklist</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
            <li>
              Register outlets in the <strong>Outlets</strong> module with unique Outlet Codes and
              geographic coverage.
            </li>
            <li>
              Assign new staff accounts to their specific Outlet ID and role under{' '}
              <strong>Employees &amp; Roles</strong>.
            </li>
            <li>
              Review pending KYC records, leave requests, and incoming ATM card transfers daily.
            </li>
            <li>
              Export daily, weekly, and monthly PDF and Excel reports from{' '}
              <strong>Documents &amp; Reports</strong>.
            </li>
          </ul>
        </div>

        <div className="space-y-2.5 pt-3 border-t border-slate-200">
          <h3 className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
            <Smartphone className="w-4 h-4 text-[#003B70]" />
            <span>4. Android Install &amp; Signed APK Generation</span>
          </h3>
          <p className="text-slate-600">
            DBBL AGENT PRO is configured as a standalone Android-ready Progressive Web App with full
            offline shell caching, adaptive maskable icons, and a web manifest at{' '}
            <span className="font-mono-tabular font-semibold text-slate-800">/manifest.webmanifest</span>.
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
            <li>
              <strong>Instant Android Install:</strong> Open the app URL in Chrome on Android and tap{' '}
              <strong>Install App</strong> (or Chrome menu &rarr; <em>Add to Home screen / Install app</em>)
              to launch DBBL AGENT PRO like a native app without a browser bar.
            </li>
            <li>
              <strong>Generate a Standalone .APK / .AAB File:</strong> Because this cloud workspace runs
              a Web/Node.js environment without local Android SDK/Gradle binaries, generate your signed
              Play-Store-ready <span className="font-mono-tabular font-semibold">.apk</span> directly from your
              deployed Shared App URL using{' '}
              <a
                href="https://www.pwabuilder.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#003B70] underline hover:text-[#E31E24]"
              >
                <span>PWABuilder</span>
                <ExternalLink className="w-3 h-3" />
              </a>{' '}
              (enter your Shared App URL &rarr; Package for Stores &rarr; Android) or locally with Bubblewrap CLI:
            </li>
          </ul>
          <pre className="p-3.5 bg-[#00284D] text-slate-100 rounded-xl overflow-x-auto text-[11px] font-mono-tabular">
{`npx @bubblewrap/cli init --manifest https://<your-shared-app-url>/manifest.webmanifest
npx @bubblewrap/cli build`}
          </pre>
        </div>
      </EnterpriseCard>
    </div>
  );
};
