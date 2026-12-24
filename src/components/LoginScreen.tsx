import { useState } from 'react';
import { LockKeyhole, LoaderCircle, ShieldCheck, KeyRound } from 'lucide-react';
import { supabase } from '../lib/supabase';

export type StaffMembership = {
  user_id: string;
  display_name: string;
  role: 'admin' | 'billing_user';
  business_id: string;
  must_change_password?: boolean;
};

const STAFF = [
  { name: 'Noufal', email: 'noufal@staff.addimprez.app' },
  { name: 'Abbas', email: 'abbas@staff.addimprez.app' },
  { name: 'Sanfar', email: 'sanfar@staff.addimprez.app' },
  { name: 'Gokul', email: 'gokul@staff.addimprez.app' },
] as const;

const BUSINESS_ID = 'd20b73df-ecb5-4a5b-ad9c-c2b64eb1be7f';

export async function loadStaffMembership(userId: string): Promise<StaffMembership> {
  const { data, error } = await supabase
    .from('business_memberships')
    .select('user_id, display_name, role, business_id')
    .eq('business_id', BUSINESS_ID)
    .eq('user_id', userId)
    .eq('is_active', true)
    .single();

  if (error || !data) {
    await supabase.auth.signOut();
    throw new Error('This login is not enabled for Addimprez. Please contact Noufal.');
  }
  return data as StaffMembership;
}

export function LoginScreen({ onAuthenticated }: { onAuthenticated: (membership: StaffMembership) => void }) {
  const [selected, setSelected] = useState('Noufal');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{8,12}$/.test(pin)) {
      setErrorMessage('Enter your 8–12 digit PIN.');
      return;
    }
    const staff = STAFF.find(person => person.name === selected);
    if (!staff) return;

    setBusy(true);
    setErrorMessage('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: staff.email, password: pin });
      if (error || !data.user) throw new Error('Incorrect name or PIN. Please try again.');
      const membership = await loadStaffMembership(data.user.id);
      if (membership.display_name !== selected) {
        await supabase.auth.signOut();
        throw new Error('This account does not match the selected name.');
      }
      onAuthenticated({ ...membership, must_change_password: data.user.user_metadata?.must_change_password !== false });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Login failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-5">
      <form onSubmit={handleLogin} className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white"><LockKeyhole size={26} /></div>
        <p className="text-center text-xs font-bold uppercase tracking-[0.25em] text-indigo-600">Addimprez Billing</p>
        <h1 className="mt-2 text-center text-2xl font-bold text-slate-900">Partner login</h1>
        <p className="mt-2 text-center text-sm text-slate-500">Select your name and enter your password.</p>
        <label className="mt-7 block text-sm font-semibold text-slate-700" htmlFor="staff-name">Your name</label>
        <select id="staff-name" value={selected} onChange={event => setSelected(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base outline-none focus:border-indigo-500">
          {STAFF.map(person => <option key={person.name} value={person.name}>{person.name}</option>)}
        </select>
        <label className="mt-5 block text-sm font-semibold text-slate-700" htmlFor="staff-pin">Password</label>
        <input id="staff-pin" type="password" inputMode="numeric" autoComplete="current-password" value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, '').slice(0, 12))} placeholder="Enter your PIN" maxLength={12} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-lg tracking-[0.3em] outline-none focus:border-indigo-500" />
        {errorMessage && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMessage}</p>}
        <button type="submit" disabled={busy || pin.length < 8} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3.5 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? <LoaderCircle className="animate-spin" size={18} /> : <ShieldCheck size={18} />}
          {busy ? 'Verifying…' : 'Secure login'}
        </button>
        <p className="mt-5 text-center text-xs text-slate-400">Your password is verified securely by Supabase Authentication.</p>
      </form>
    </div>
  );
}


export function ChangePasswordScreen({ onComplete }: { onComplete: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [success, setSuccess] = useState(false);

  const handleChange = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 10) { setErrorMessage('Choose a password with at least 10 characters.'); return; }
    if (password !== confirm) { setErrorMessage('The passwords do not match.'); return; }
    setBusy(true); setErrorMessage('');
    try {
      const { error } = await supabase.auth.updateUser({
        password,
        data: { must_change_password: false },
      });
      if (error) throw error;
      setSuccess(true);
      window.setTimeout(onComplete, 900);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to change password. Please try again.');
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-5">
      <form onSubmit={handleChange} className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white"><KeyRound size={26} /></div>
        <p className="text-center text-xs font-bold uppercase tracking-[0.25em] text-indigo-600">Addimprez Billing</p>
        <h1 className="mt-2 text-center text-2xl font-bold text-slate-900">Set your own password</h1>
        <p className="mt-2 text-center text-sm text-slate-500">For security, change your temporary password before entering the workspace.</p>
        <label className="mt-7 block text-sm font-semibold text-slate-700" htmlFor="new-password">New password</label>
        <input id="new-password" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-500" placeholder="At least 10 characters" maxLength={72} />
        <label className="mt-5 block text-sm font-semibold text-slate-700" htmlFor="confirm-password">Confirm new password</label>
        <input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-500" placeholder="Enter it again" maxLength={72} />
        {errorMessage && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMessage}</p>}
        {success && <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">Password changed. Opening your workspace…</p>}
        <button type="submit" disabled={busy || success || password.length < 10 || !confirm} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3.5 font-semibold text-white disabled:opacity-50">
          {busy ? <LoaderCircle className="animate-spin" size={18} /> : <ShieldCheck size={18} />}
          {busy ? 'Updating…' : 'Save new password'}
        </button>
      </form>
    </div>
  );
}
