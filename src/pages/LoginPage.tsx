import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { MaterialXLogo } from '../components/Logo';
import { api, getApiErrorMessage } from '../services/api';

type AuthMode = 'login' | 'register' | 'forgot';

export function LoginPage() {
  const { user, loading, needsSetup, login, setupOwner, register } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [submitting, setSubmitting] = useState(false);

  // Shared form fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FC]">
        <div className="text-sm text-slate-500">Connecting to MaterialX...</div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (needsSetup) {
        await setupOwner({ name, email, phone, password });
        toast.success('Owner account created. Welcome to MaterialX!');
      } else if (mode === 'login') {
        await login(email, password);
        toast.success('Signed in to MaterialX');
      } else if (mode === 'register') {
        await register({ name, email, phone, password });
        toast.success('Account registered successfully');
      } else if (mode === 'forgot') {
        if (resetStep === 'request') {
          const res = await api.post('/auth/forgot-password', { email });
          toast.info(res.data?.data?.note || res.data?.message);
          setResetStep('confirm');
        } else {
          await api.post('/auth/reset-password', { email, token: resetToken, newPassword: password });
          toast.success('Password reset complete. Sign in with your new password.');
          setMode('login');
          setResetStep('request');
        }
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="flex justify-center">
          <MaterialXLogo size={48} />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 tracking-tight">
          MaterialX
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Building Material Shop Management System
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8">
          {needsSetup ? (
            <div className="mb-5 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
              <div className="font-semibold">Initial Shop Owner Setup</div>
              <p className="mt-1 text-blue-800">
                Create the Shop Owner account to unlock MaterialX. Sample building material inventory, customers, and ledgers are ready inside.
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register Staff
              </button>
              <button
                type="button"
                onClick={() => setMode('forgot')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'forgot' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Reset Password
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(needsSetup || mode === 'register') && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rajesh Kulkarni"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number (Optional)</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98230 11223"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@materialx.in"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            {mode === 'forgot' && !needsSetup && resetStep === 'confirm' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reset Token</label>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
            )}

            {(needsSetup || mode !== 'forgot' || resetStep === 'confirm') && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {mode === 'forgot' ? 'New Password' : 'Password'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {submitting
                ? 'Please wait...'
                : needsSetup
                ? 'Create Owner Account & Enter Workspace'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Register Account'
                : resetStep === 'request'
                ? 'Request Password Reset'
                : 'Confirm Password Reset'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
