import { useState } from 'react';
import {
  Dumbbell,
  ShieldAlert,
  LogOut,
  Loader2,
  ArrowRight,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CalendarCheck,
  CreditCard,
  RefreshCw,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { PASSWORD_ADMIN_EMAIL } from '../lib/firebase';

interface LoginScreenProps {
  user: User | null;
  isUnauthorized: boolean;
  authLoading: boolean;
  authError: string | null;
  onEmailPasswordAuth: (email: string, password: string, mode: 'signin' | 'register') => void;
  onSignOut: () => void;
}

export function LoginScreen({
  user,
  isUnauthorized,
  authLoading,
  authError,
  onEmailPasswordAuth,
  onSignOut,
}: LoginScreenProps) {
  const [email, setEmail] = useState(PASSWORD_ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid admin email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    onEmailPasswordAuth(trimmedEmail, password, mode);
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-[#08090C] text-gray-100 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Athletic Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-7 relative overflow-hidden bg-[#0D0F14] border-r border-white/10 p-12 flex-col justify-between">
        {/* Subtle geometric grid + warm orange ambient light */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute -top-36 -left-28 w-[540px] h-[540px] rounded-full bg-orange-500/15 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 -right-24 w-[440px] h-[440px] rounded-full bg-emerald-500/10 blur-3xl pointer-events-none"
        />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-white shadow-lg shadow-orange-500/20 shrink-0">
            <Dumbbell className="w-5 h-5" />
          </div>
          <span className="text-xl font-bold text-white font-display tracking-tight">
            IronPulse Fitness Club
          </span>
        </div>

        {/* Hero Copy + Feature Highlights */}
        <div className="relative z-10 max-w-xl space-y-8 my-auto py-8">
          <div className="space-y-4">
            <h1 className="text-4xl xl:text-5xl font-bold text-white font-display tracking-tight leading-[1.1] [text-wrap:balance]">
              Run your gym floor with precision and speed.
            </h1>
            <p className="text-base text-gray-400 leading-relaxed max-w-lg">
              Manage every member profile, monthly PKR fee, renewal schedule, digital ID card, and
              daily attendance calendar from one streamlined admin desk.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            <div className="flex items-start gap-4 p-4 rounded-xl bg-[#13161E]/95 border border-white/10">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <CalendarCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Per-Member Attendance Calendar</h2>
                <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                  Mark Present or Absent in one click with monthly attendance percentages and full
                  history across months.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-xl bg-[#13161E]/95 border border-white/10">
              <div className="w-10 h-10 rounded-lg bg-orange-500/15 text-orange-400 flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Smart Renewal & PKR Fee Alerts</h2>
                <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                  Spot memberships expiring within 7 days, extend plans instantly, and preserve all
                  attendance records.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-xl bg-[#13161E]/95 border border-white/10">
              <div className="w-10 h-10 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Digital ID Card Management</h2>
                <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                  Upload, preview, and update member ID cards right inside each member profile.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Quiet Footer */}
        <div className="relative z-10 flex items-center gap-3 text-xs text-gray-500">
          <span>Gym Operations Suite</span>
          <span aria-hidden="true">·</span>
          <span>PKR Billing</span>
          <span aria-hidden="true">·</span>
          <span>Daily Attendance</span>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-12 bg-[#08090C]">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-white shrink-0">
              <Dumbbell className="w-5 h-5" />
            </div>
            <div>
              <span className="text-lg font-bold text-white font-display block">
                IronPulse Fitness Club
              </span>
              <span className="text-xs text-gray-400">Admin Portal</span>
            </div>
          </div>

          {isUnauthorized && user ? (
            <div className="bg-[#12141A] border border-white/10 rounded-2xl p-6 space-y-5 shadow-2xl">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-red-500/10 border border-red-500/25">
                <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-red-300">Admin Authorization Required</p>
                  <p className="text-xs text-gray-300 leading-relaxed">
                    Signed in as <span className="font-mono text-white">{user.email}</span>, which
                    is not authorized as a gym administrator yet.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[#08090C] border border-white/10 space-y-1.5">
                <p className="text-xs text-gray-400">
                  Account ID (share with primary admin for staff access):
                </p>
                <p className="text-xs font-mono text-orange-300 break-all select-all">{user.uid}</p>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1B1E24] hover:bg-[#242830] border border-white/10 text-gray-200 text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out & Switch Account</span>
              </button>
            </div>
          ) : (
            <div className="bg-[#12141A] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-500/60 to-transparent"
              />

              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold text-white font-display tracking-tight">
                  {mode === 'signin' ? 'Admin Sign In' : 'Create Admin Account'}
                </h2>
                <p className="text-sm text-gray-400">
                  {mode === 'signin'
                    ? 'Sign in with your gym administrator email and password.'
                    : 'Register the administrator account for first-time setup.'}
                </p>
              </div>

              {/* Mode Switch */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#08090C] border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setLocalError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-[#1D2129] text-white'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setLocalError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-[#1D2129] text-white'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  First-Time Setup
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="admin-email" className="block text-xs font-medium text-gray-300 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@gym.pk"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#08090C] border border-white/12 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-password" className="block text-xs font-medium text-gray-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-11 py-2.5 text-sm bg-[#08090C] border border-white/12 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-200 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {displayError && (
                  <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/25 text-xs text-red-300 leading-relaxed">
                    {displayError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-sm font-semibold rounded-lg transition-all shadow-lg shadow-orange-500/15 disabled:opacity-60 cursor-pointer"
                >
                  {authLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{mode === 'signin' ? 'Signing in...' : 'Creating account...'}</span>
                    </>
                  ) : (
                    <>
                      <span>{mode === 'signin' ? 'Sign In to Dashboard' : 'Create Admin Account'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
