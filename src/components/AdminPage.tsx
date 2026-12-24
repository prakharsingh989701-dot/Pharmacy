import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Lock,
  LogOut,
  Pencil,
  Settings,
  X,
} from 'lucide-react';
import {
  BillHistoryEntry,
  MedicineItem,
  PharmacyProfile,
  UpdateLogEntry,
} from '../types/pharmacy';
import { formatIndianDate } from '../data/defaultData';
import { BillUploadTab } from './BillUploadTab';
import { ManualStockTab } from './ManualStockTab';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useI18n } from '../i18n/I18nContext';

interface AdminPageProps {
  onNavigateHome: () => void;
  onPublicDataSync: (profile: PharmacyProfile, medicines: MedicineItem[]) => void;
}

interface ExpiryAlertSummary {
  expiredCount: number;
  nearExpiryCount: number;
  items: Array<{ id: string; brandName: string; expiryDate?: string; status: 'expired' | 'near_expiry'; daysLeft: number | null }>;
}

export function AdminPage({ onNavigateHome, onPublicDataSync }: AdminPageProps) {
  const { dict, tr } = useI18n();
  // Auth state kept strictly in JS/React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('Pharmacy Staff');
  const [isSetupRequired, setIsSetupRequired] = useState<boolean | null>(null);
  const [isEnvManaged, setIsEnvManaged] = useState(false);

  // Login / Setup form
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [staffNameInput, setStaffNameInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Admin data state
  const [activeTab, setActiveTab] = useState<'bill' | 'manual'>('bill');
  const [manualInitialFilter, setManualInitialFilter] = useState<'all' | 'near_expiry' | 'expired'>('all');
  const [profile, setProfile] = useState<PharmacyProfile | null>(null);
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [logs, setLogs] = useState<UpdateLogEntry[]>([]);
  const [billHistory, setBillHistory] = useState<BillHistoryEntry[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<ExpiryAlertSummary>({
    expiredCount: 0,
    nearExpiryCount: 0,
    items: [],
  });
  const [showSettings, setShowSettings] = useState(false);
  const [draftProfile, setDraftProfile] = useState<PharmacyProfile | null>(null);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  useEffect(() => {
    document.title = tr(dict.hero.adminMetaTitle, { name: profile?.name || 'Arogya Kendra' });
  }, [dict.hero.adminMetaTitle, profile?.name, tr]);

  useEffect(() => {
    let mounted = true;
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data) => {
        if (mounted) {
          setIsSetupRequired(Boolean(data?.isSetupRequired));
          setIsEnvManaged(Boolean(data?.isEnvManaged));
        }
      })
      .catch(() => {
        if (mounted) setIsSetupRequired(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function loadAdminData(activeToken: string) {
    const res = await fetch('/api/admin/data', {
      headers: { Authorization: `Bearer ${activeToken}` },
    });
    if (res.status === 401) {
      setToken(null);
      return;
    }
    const data = await res.json();
    setProfile(data.profile);
    setMedicines(data.medicines || []);
    setLogs(data.logs || []);
    setBillHistory(data.billHistory || []);
    setExpiryAlerts(data.expiryAlerts || { expiredCount: 0, nearExpiryCount: 0, items: [] });
    if (data.profile && data.medicines) {
      onPublicDataSync(data.profile, data.medicines);
    }
  }

  async function handleSetupSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (passwordInput.length < 8) {
      setAuthError(dict.admin.errMinPassword);
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError(dict.admin.errPasswordMismatch);
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: passwordInput,
          staffName: staffNameInput.trim() || 'Pharmacy Owner',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || dict.admin.errSetupFailed);
      setIsSetupRequired(false);
      setToken(data.token);
      setStaffName(data.staffName || 'Pharmacy Owner');
      setPasswordInput('');
      setConfirmPasswordInput('');
      await loadAdminData(data.token);
    } catch (err: any) {
      setAuthError(err?.message || dict.admin.errSetupFailed);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: passwordInput,
          staffName: staffNameInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || dict.admin.errIncorrectPassword);
      setToken(data.token);
      setStaffName(data.staffName || 'Pharmacy Staff');
      setPasswordInput('');
      await loadAdminData(data.token);
    } catch (err: any) {
      setAuthError(err?.message || dict.admin.errLoginFailed);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    if (token) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken(null);
    setProfile(null);
    setMedicines([]);
  }

  function handleSaveSettingsPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !draftProfile) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftProfile({
          ...draftProfile,
          pharmacist: { ...draftProfile.pharmacist, photoUrl: reader.result as string },
        });
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!draftProfile || !token) return;
    setSettingsMsg(null);
    const res = await fetch('/api/admin/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(draftProfile),
    });
    if (res.status === 401) {
      setToken(null);
      return;
    }
    const data = await res.json();
    if (res.ok && data.profile) {
      setProfile(data.profile);
      onPublicDataSync(data.profile, medicines);
      setSettingsMsg(dict.admin.settingsSaved);
    }
  }

  // --- Unauthenticated Login / First-Run Setup View ---
  if (!token) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex flex-col justify-between p-5 sm:p-8">
        <div className="max-w-[1200px] w-full mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#0B4F8A] hover:text-[#083A66] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
            {dict.admin.backPublic}
          </button>
          <LanguageSwitcher />
        </div>

        <div className="max-w-md w-full mx-auto bg-white border border-[#C6D6E5] rounded-2xl p-7 sm:p-9 elevated-card my-10">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-[#0B4F8A]/10 text-[#0B4F8A] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-serif text-2xl text-[#0B1B2B]">
                {isSetupRequired ? dict.admin.setupTitle : dict.admin.loginTitle}
              </h1>
              <p className="text-xs text-[#4B6075]">
                {dict.admin.portalSub}
              </p>
            </div>
          </div>

          {isSetupRequired === null ? (
            <p className="text-sm text-[#4B6075] py-6 text-center">{dict.admin.checkingAccess}</p>
          ) : isSetupRequired ? (
            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <p className="text-xs text-[#4B6075] leading-relaxed bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg p-3">
                {dict.admin.setupHint}
              </p>
              <div>
                <label className="block text-xs font-medium text-[#0B1B2B] mb-1">
                  {dict.admin.yourName}
                </label>
                <input
                  value={staffNameInput}
                  onChange={(e) => setStaffNameInput(e.target.value)}
                  placeholder={dict.admin.namePlaceholder}
                  className="w-full h-11 px-3.5 text-sm bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0B1B2B] mb-1">
                  {dict.admin.createPassword}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={dict.admin.minCharsPlaceholder}
                  className="w-full h-11 px-3.5 text-sm bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0B1B2B] mb-1">
                  {dict.admin.confirmPassword}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder={dict.admin.reenterPlaceholder}
                  className="w-full h-11 px-3.5 text-sm bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              {authError && <p className="text-xs text-[#991B1B] font-medium">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-11 text-sm font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {authLoading ? dict.admin.savingPassword : dict.admin.setPasswordBtn}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <p className="text-xs text-[#4B6075] leading-relaxed">
                {dict.admin.loginHint}
                {isEnvManaged ? dict.admin.envManaged : ''}
              </p>
              <div>
                <label className="block text-xs font-medium text-[#0B1B2B] mb-1">
                  {dict.admin.staffNameLabel}
                </label>
                <input
                  value={staffNameInput}
                  onChange={(e) => setStaffNameInput(e.target.value)}
                  placeholder={dict.admin.namePlaceholder}
                  className="w-full h-11 px-3.5 text-sm bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0B1B2B] mb-1">
                  {dict.admin.adminPasswordLabel}
                </label>
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={dict.admin.enterPasswordPlaceholder}
                  className="w-full h-11 px-3.5 text-sm bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              {authError && <p className="text-xs text-[#991B1B] font-medium">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-11 text-sm font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {authLoading ? dict.admin.signingIn : dict.admin.signInBtn}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-[#4B6075]">
          {dict.admin.publicAccessFooter}
        </p>
      </div>
    );
  }

  // --- Authenticated Admin Workspace ---
  const totalExpiryCount = expiryAlerts.expiredCount + expiryAlerts.nearExpiryCount;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0B1B2B] flex flex-col">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#D7E1EC]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4F8A] hover:text-[#083A66] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
              {dict.admin.publicSite}
            </button>
            <span className="h-5 w-px bg-[#D7E1EC] hidden sm:inline-block" aria-hidden="true" />
            <div className="hidden sm:block min-w-0">
              <p className="font-serif text-base font-semibold truncate">{profile?.name || 'Pharmacy Admin'}</p>
              <p className="text-[11px] text-[#4B6075] truncate">{tr(dict.admin.signedInAs, { name: staffName })}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={() => {
                setDraftProfile(profile);
                setSettingsMsg(null);
                setShowSettings(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1B2B] bg-[#EDF2F7] rounded-lg hover:bg-[#D7E1EC] cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{dict.admin.settingsBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#991B1B] bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{dict.admin.signOutBtn}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 sm:px-8 py-8 space-y-6">
        {/* Status Summary & Dates */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#0B4F8A] mb-1">{dict.admin.consoleEyebrow}</p>
            <h1 className="font-serif text-3xl text-[#0B1B2B]">{dict.admin.consoleTitle}</h1>
            {profile && (
              <p className="text-xs text-[#4B6075] mt-1.5">
                {dict.admin.lastUpdated}{' '}
                <span className="font-mono text-[#0B1B2B]">{formatIndianDate(profile.lastUpdated)}</span>
                {' · '}
                {dict.admin.nextUpdateDue}{' '}
                <span className="font-mono text-[#0F766E]">{formatIndianDate(profile.nextUpdateDue)}</span>
              </p>
            )}
          </div>

          {/* 2 Primary Tabs */}
          <div
            role="tablist"
            aria-label={dict.admin.consoleTitle}
            className="inline-flex items-center p-1 bg-white border border-[#D7E1EC] rounded-xl self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bill'}
              onClick={() => setActiveTab('bill')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'bill'
                  ? 'bg-[#0B4F8A] text-white'
                  : 'text-[#4B6075] hover:text-[#0B1B2B]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              {dict.admin.tabBill}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'manual'}
              onClick={() => {
                setManualInitialFilter('all');
                setActiveTab('manual');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'manual'
                  ? 'bg-[#0B4F8A] text-white'
                  : 'text-[#4B6075] hover:text-[#0B1B2B]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              {dict.admin.tabManual}
            </button>
          </div>
        </div>

        {/* Expired / Near-Expiry Alert Strip (Admin Only) */}
        {totalExpiryCount > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  {dict.admin.expiryAlertPrefix}{' '}
                  {expiryAlerts.expiredCount > 0
                    ? tr(dict.admin.expiredWord, { count: expiryAlerts.expiredCount })
                    : ''}
                  {tr(dict.admin.nearExpiryCount, { count: expiryAlerts.nearExpiryCount })}
                </p>
                <p className="mt-0.5 text-amber-900/80">
                  {expiryAlerts.items
                    .slice(0, 4)
                    .map((i) => `${i.brandName} (${i.expiryDate})`)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setManualInitialFilter(expiryAlerts.expiredCount > 0 ? 'expired' : 'near_expiry');
                setActiveTab('manual');
              }}
              className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-amber-200/70 hover:bg-amber-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {dict.admin.reviewFlaggedBtn}
            </button>
          </div>
        )}

        {/* Active Tab View */}
        {activeTab === 'bill' ? (
          <BillUploadTab
            token={token}
            staffName={staffName}
            medicines={medicines}
            billHistory={billHistory}
            onUnauthorized={() => setToken(null)}
            onApplied={(data) => {
              setMedicines(data.medicines);
              setProfile(data.profile);
              setLogs(data.logs);
              setBillHistory((prev) => [data.billEntry, ...prev]);
              onPublicDataSync(data.profile, data.medicines);
              loadAdminData(token);
            }}
            onRolledBack={(data) => {
              setMedicines(data.medicines);
              setProfile(data.profile);
              setLogs(data.logs);
              setBillHistory(data.billHistory);
              onPublicDataSync(data.profile, data.medicines);
              loadAdminData(token);
            }}
          />
        ) : (
          <ManualStockTab
            key={manualInitialFilter}
            token={token}
            medicines={medicines}
            defaultThreshold={profile?.lowStockThreshold ?? 15}
            initialFilter={manualInitialFilter}
            onUnauthorized={() => setToken(null)}
            onDataChanged={(data) => {
              setMedicines(data.medicines);
              setProfile(data.profile);
              setLogs(data.logs);
              onPublicDataSync(data.profile, data.medicines);
              loadAdminData(token);
            }}
          />
        )}

        {/* Recent Update Activity Log */}
        {logs.length > 0 && (
          <section className="bg-white border border-[#D7E1EC] rounded-2xl p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-[#0B1B2B] mb-3">{dict.admin.recentLogTitle}</h2>
            <div className="divide-y divide-[#EDF2F7] text-xs">
              {logs.slice(0, 6).map((l) => (
                <div key={l.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[#0B1B2B]">
                    {l.summary}{' '}
                    <span className="text-[#4B6075]">
                      · {l.source}
                      {l.updatedBy ? ` (${l.updatedBy})` : ''}
                    </span>
                  </span>
                  <span className="font-mono text-[#4B6075] whitespace-nowrap shrink-0">
                    {formatIndianDate(l.date)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Pharmacy Settings Modal */}
      {showSettings && draftProfile && (
        <div
          className="fixed inset-0 z-50 bg-[#081726]/50 flex items-center justify-center p-4"
          onClick={() => setShowSettings(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveSettings}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#D7E1EC] rounded-2xl max-w-xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EDF2F7]">
              <h2 className="font-serif text-xl text-[#0B1B2B]">{dict.admin.settingsTitle}</h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label={dict.common.close}
                className="p-1 text-[#4B6075] hover:text-[#0B1B2B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-[#4B6075] mb-1">{dict.admin.pharmacyName}</label>
                <input
                  value={draftProfile.name}
                  onChange={(e) => setDraftProfile({ ...draftProfile, name: e.target.value })}
                  className="w-full h-10 px-3 bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[#4B6075] mb-1">{dict.admin.phoneNumber}</label>
                <input
                  value={draftProfile.contactPhone}
                  onChange={(e) => setDraftProfile({ ...draftProfile, contactPhone: e.target.value })}
                  className="w-full h-10 px-3 bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[#4B6075] mb-1">{dict.admin.whatsappNumber}</label>
                <input
                  value={draftProfile.whatsappNumber || ''}
                  onChange={(e) => setDraftProfile({ ...draftProfile, whatsappNumber: e.target.value })}
                  placeholder="915224089120"
                  className="w-full h-10 px-3 font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[#4B6075] mb-1">{dict.admin.publicUrlLabel}</label>
                <input
                  type="url"
                  value={draftProfile.publicUrl}
                  onChange={(e) => setDraftProfile({ ...draftProfile, publicUrl: e.target.value })}
                  className="w-full h-10 px-3 font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[#4B6075] mb-1">{dict.admin.lowStockLimit}</label>
                <input
                  type="number"
                  min="1"
                  value={draftProfile.lowStockThreshold ?? 15}
                  onChange={(e) =>
                    setDraftProfile({
                      ...draftProfile,
                      lowStockThreshold: Math.max(1, Number(e.target.value) || 15),
                    })
                  }
                  className="w-full h-10 px-3 font-mono bg-[#F6F8FB] border border-[#D7E1EC] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[#4B6075] mb-1">{dict.admin.pharmacistPhoto}</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleSaveSettingsPhoto}
                  className="block w-full text-[11px] file:mr-2 file:py-1.5 file:px-2.5 file:rounded file:border-0 file:bg-[#EDF2F7] file:text-[#0B1B2B]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#EDF2F7] flex items-center justify-between gap-3">
              {settingsMsg ? (
                <span className="text-xs font-medium text-[#0F766E]">{settingsMsg}</span>
              ) : (
                <span className="text-xs text-[#4B6075]">{dict.admin.settingsHint}</span>
              )}
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B4F8A] rounded-lg hover:bg-[#083A66] cursor-pointer"
              >
                {dict.admin.saveSettingsBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
