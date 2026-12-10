import { useEffect, useState } from 'react';
import {
  Database,
  Loader2,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { PASSWORD_ADMIN_EMAIL, PRIMARY_ADMIN_EMAIL } from '../lib/firebase';
import {
  addAuthorizedAdmin,
  listAuthorizedAdmins,
  removeAllDemoData,
  removeAuthorizedAdmin,
  seedDemoDataIfNeeded,
  updateGymSettings,
} from '../services/gymService';
import { AdminUser, GymSettings, Member } from '../types/gym';
import { ConfirmModal } from '../components/ConfirmModal';

interface SettingsPageProps {
  settings: GymSettings;
  members: Member[];
  adminUid: string;
  adminEmail: string;
  onSettingsUpdated: (next: GymSettings) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function SettingsPage({
  settings,
  members,
  adminUid,
  adminEmail,
  onSettingsUpdated,
  onNotify,
}: SettingsPageProps) {
  const [gymName, setGymName] = useState(settings.gymName);
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [contactPhone, setContactPhone] = useState(settings.contactPhone);
  const [address, setAddress] = useState(settings.address);
  const [defaultMonthlyFee, setDefaultMonthlyFee] = useState(String(settings.defaultMonthlyFee));
  const [expiringSoonDays, setExpiringSoonDays] = useState(String(settings.expiringSoonDays));
  const [savingSettings, setSavingSettings] = useState(false);

  const [demoBusy, setDemoBusy] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);

  const isPrimaryAdmin =
    adminEmail === PRIMARY_ADMIN_EMAIL || adminEmail === PASSWORD_ADMIN_EMAIL;
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const demoCount = members.filter((m) => m.isDemo).length;
  const realCount = members.length - demoCount;

  useEffect(() => {
    setGymName(settings.gymName);
    setOwnerName(settings.ownerName);
    setContactPhone(settings.contactPhone);
    setAddress(settings.address);
    setDefaultMonthlyFee(String(settings.defaultMonthlyFee));
    setExpiringSoonDays(String(settings.expiringSoonDays));
  }, [settings]);

  useEffect(() => {
    if (!isPrimaryAdmin) return;
    listAuthorizedAdmins()
      .then(setAdmins)
      .catch(() => {
        // Non-blocking
      });
  }, [isPrimaryAdmin]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const payload = {
        gymName: gymName.trim() || 'IronPulse Fitness Club',
        ownerName: ownerName.trim() || 'Gym Administrator',
        contactPhone: contactPhone.trim(),
        address: address.trim(),
        defaultMonthlyFee: Number(defaultMonthlyFee) || 4500,
        expiringSoonDays: Number(expiringSoonDays) || 7,
        demoSeeded: settings.demoSeeded,
      };
      await updateGymSettings(payload, adminUid);
      onSettingsUpdated({ ...settings, ...payload });
      onNotify('success', 'Settings Saved', 'Gym profile and defaults updated.');
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRemoveDemoData = async () => {
    setDemoBusy(true);
    try {
      const count = await removeAllDemoData();
      onNotify('success', 'Demo Data Deleted', `Removed ${count} sample demo members and their attendance records.`);
      setConfirmClearDemo(false);
    } catch (err) {
      onNotify('error', 'Failed to remove demo data', err instanceof Error ? err.message : String(err));
    } finally {
      setDemoBusy(false);
    }
  };

  const handleRestoreDemoData = async () => {
    setDemoBusy(true);
    try {
      await seedDemoDataIfNeeded(adminUid, true);
      onNotify('success', 'Sample Demo Data Added', '6 realistic Pakistani gym members and attendance entries are ready.');
    } catch (err) {
      onNotify('error', 'Failed to seed demo data', err instanceof Error ? err.message : String(err));
    } finally {
      setDemoBusy(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminUid.trim() || !newAdminEmail.trim() || !newAdminName.trim()) return;
    setAdminBusy(true);
    try {
      await addAuthorizedAdmin(newAdminUid, newAdminEmail, newAdminName, adminUid);
      const refreshed = await listAuthorizedAdmins();
      setAdmins(refreshed);
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      onNotify('success', 'Admin Added', 'Staff admin has been granted access.');
    } catch (err) {
      onNotify('error', 'Failed to add admin', err instanceof Error ? err.message : String(err));
    } finally {
      setAdminBusy(false);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    setAdminBusy(true);
    try {
      await removeAuthorizedAdmin(uid);
      setAdmins((prev) => prev.filter((a) => a.uid !== uid));
      onNotify('info', 'Admin Removed', 'Access revoked for selected staff account.');
    } catch (err) {
      onNotify('error', 'Failed to remove admin', err instanceof Error ? err.message : String(err));
    } finally {
      setAdminBusy(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white font-display tracking-tight">Settings</h2>
        <p className="text-sm text-gray-400 mt-0.5">
          Configure gym profile defaults, manage sample demo records, and control admin access.
        </p>
      </div>

      {/* Gym Profile Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-[#131519] border border-white/10 rounded-xl p-6 space-y-5"
      >
        <h3 className="text-base font-semibold text-white font-display border-b border-white/10 pb-3">
          Gym Profile & Fee Defaults
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="gymName" className="block text-xs font-medium text-gray-300 mb-1.5">
              Gym Name
            </label>
            <input
              id="gymName"
              type="text"
              required
              value={gymName}
              onChange={(e) => setGymName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label htmlFor="ownerName" className="block text-xs font-medium text-gray-300 mb-1.5">
              Owner / Manager Name
            </label>
            <input
              id="ownerName"
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label htmlFor="contactPhone" className="block text-xs font-medium text-gray-300 mb-1.5">
              Gym Contact Phone
            </label>
            <input
              id="contactPhone"
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label htmlFor="defaultFee" className="block text-xs font-medium text-gray-300 mb-1.5">
              Default Monthly Fee (PKR)
            </label>
            <input
              id="defaultFee"
              type="number"
              min={0}
              max={500000}
              value={defaultMonthlyFee}
              onChange={(e) => setDefaultMonthlyFee(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label htmlFor="expDays" className="block text-xs font-medium text-gray-300 mb-1.5">
              Expiring Soon Alert Window (Days)
            </label>
            <input
              id="expDays"
              type="number"
              min={1}
              max={60}
              value={expiringSoonDays}
              onChange={(e) => setExpiringSoonDays(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label htmlFor="gymAddress" className="block text-xs font-medium text-gray-300 mb-1.5">
              Gym Address
            </label>
            <input
              id="gymAddress"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-orange-500 hover:bg-orange-600 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Settings</span>
          </button>
        </div>
      </form>

      {/* Demo Data Management */}
      <section className="bg-[#131519] border border-white/10 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-white/10 pb-3">
          <Database className="w-5 h-5 text-orange-400" />
          <h3 className="text-base font-semibold text-white font-display">
            Demo Data Management
          </h3>
        </div>

        <p className="text-sm text-gray-400 leading-relaxed">
          Your database currently contains{' '}
          <span className="font-mono text-white font-semibold">{realCount}</span> real members and{' '}
          <span className="font-mono text-orange-400 font-semibold">{demoCount}</span> sample demo
          members (marked with <span className="text-gray-200">&ldquo;Demo&rdquo;</span>). You can
          remove all demo records cleanly once you start adding real gym members.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {demoCount > 0 && (
            <button
              type="button"
              disabled={demoBusy}
              onClick={() => setConfirmClearDemo(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All Demo Data ({demoCount})</span>
            </button>
          )}
          <button
            type="button"
            disabled={demoBusy}
            onClick={handleRestoreDemoData}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-200 bg-[#1B1E24] hover:bg-[#252A33] border border-white/10 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {demoBusy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Load Sample Demo Members</span>
          </button>
        </div>
      </section>

      {/* Authorized Admins (Primary Admin Only) */}
      {isPrimaryAdmin && (
        <section className="bg-[#131519] border border-white/10 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-white/10 pb-3">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-semibold text-white font-display">
              Authorized Staff Admins
            </h3>
          </div>

          <p className="text-xs text-gray-400">
            Primary Owner: <span className="font-mono text-gray-200">{PASSWORD_ADMIN_EMAIL}</span>.
            You can grant additional staff accounts access by entering their Account ID and verified
            email address.
          </p>

          <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Staff Account ID"
              value={newAdminUid}
              onChange={(e) => setNewAdminUid(e.target.value)}
              className="px-3 py-2 text-xs font-mono bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
            <input
              type="email"
              placeholder="Staff Email"
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className="px-3 py-2 text-xs bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
            <input
              type="text"
              placeholder="Staff Name"
              value={newAdminName}
              onChange={(e) => setNewAdminName(e.target.value)}
              className="px-3 py-2 text-xs bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
            />
            <button
              type="submit"
              disabled={adminBusy}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-500 hover:bg-orange-600 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Authorize Admin</span>
            </button>
          </form>

          {admins.length > 0 && (
            <div className="divide-y divide-white/8 border-t border-white/8">
              {admins.map((a) => (
                <div key={a.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="text-gray-200 font-medium">{a.name}</p>
                    <p className="text-gray-500 font-mono">
                      {a.email} · {a.uid}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={adminBusy}
                    onClick={() => handleRemoveAdmin(a.uid)}
                    className="px-2.5 py-1 text-red-400 hover:bg-red-500/10 border border-red-500/20 rounded-md cursor-pointer"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <ConfirmModal
        open={confirmClearDemo}
        title="Delete All Demo Members?"
        description={`This will permanently remove all ${demoCount} sample demo members, their demo ID cards, and their demo attendance records. Your real members will not be affected.`}
        confirmLabel="Delete Demo Data"
        loading={demoBusy}
        onConfirm={handleRemoveDemoData}
        onCancel={() => setConfirmClearDemo(false)}
      />
    </div>
  );
}
