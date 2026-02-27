import React, { useState, useEffect, useCallback } from 'react';

// When VITE_API_URL is not set, use same origin so Vite proxy (dev) or same host (prod) is used
function getApiBase() {
  let base = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
  if (base && !/^https?:\/\//i.test(base)) base = 'https://' + base;
  return base;
}
const apiBase = getApiBase();
const STORAGE_KEY = 'adminToken';
function getStoredToken() {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

function formatTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function dateFromIso(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toISOString().slice(0, 10);
  } catch {
    return '';
  }
}

function timeFromIso(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toTimeString().slice(0, 5);
  } catch {
    return '';
  }
}

export default function Admin() {
  const [token, setToken] = useState(getStoredToken);
  const [bookings, setBookings] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', phone: '', email: '', service: '', date: '', time: '' });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const authHeaders = () => (token ? { 'x-admin-key': token } : {});

  const fetchBookings = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const url = apiBase ? `${apiBase}/api/bookings` : '/api/bookings';
      const res = await fetch(url, { headers: authHeaders() });
      if (res.status === 401) {
        sessionStorage.removeItem(STORAGE_KEY);
        setToken(null);
        return;
      }
      if (!res.ok) throw new Error('Failed to load bookings');
      const data = await res.json();
      setBookings(Array.isArray(data) ? data : (data?.items || []));
    } catch (e) {
      setError(e?.message || 'Failed to load bookings');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchServices = useCallback(async () => {
    try {
      const url = apiBase ? `${apiBase}/api/services` : '/api/services';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setServices(data.services || []);
      }
    } catch {
      setServices([]);
    }
  }, []);

  useEffect(() => {
    if (token) {
      fetchBookings();
    } else {
      setLoading(false);
    }
    fetchServices();
  }, [token, fetchBookings, fetchServices]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginPassword.trim()) {
      setLoginError('Enter password');
      return;
    }
    setLoginError('');
    setLoginLoading(true);
    try {
      const url = apiBase ? `${apiBase}/api/admin/login` : '/api/admin/login';
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: loginPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(data?.error || `Login failed (${res.status})`);
        return;
      }
      const newToken = data.token;
      if (newToken) {
        sessionStorage.setItem(STORAGE_KEY, newToken);
        setToken(newToken);
        setLoginPassword('');
        setLoading(true);
      } else {
        setLoginError('Invalid response');
      }
    } catch (e) {
      setLoginError(e?.message || 'Login failed');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    setToken(null);
    setBookings([]);
    setError('');
  };

  const handleRefresh = () => {
    setLoading(true);
    fetchBookings();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this booking?')) return;
    setDeletingId(id);
    try {
      const url = apiBase ? `${apiBase}/api/bookings/${id}` : `/api/bookings/${id}`;
      const res = await fetch(url, { method: 'DELETE', headers: authHeaders() });
      if (res.status === 401) {
        sessionStorage.removeItem(STORAGE_KEY);
        setToken(null);
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Delete failed');
      }
      await fetchBookings();
    } catch (e) {
      alert(e?.message || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const openEdit = (b) => {
    setEditingId(b.id);
    setEditForm({
      name: b.customer_name || '',
      phone: b.customer_phone || '',
      email: b.customer_email || '',
      service: b.service_id || '',
      date: dateFromIso(b.start),
      time: timeFromIso(b.start),
    });
    setSaveError('');
  };

  const closeEdit = () => {
    setEditingId(null);
    setSaveError('');
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingId) return;
    const { name, phone, email, service, date, time } = editForm;
    if (!name?.trim() || !phone?.trim() || !service || !date || !time) {
      setSaveError('Please fill Name, Phone, Service, Date and Time.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const url = apiBase ? `${apiBase}/api/bookings/${editingId}` : `/api/bookings/${editingId}`;
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim(), email: (email || '').trim() || undefined, service, date, time }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        sessionStorage.removeItem(STORAGE_KEY);
        setToken(null);
        return;
      }
      if (!res.ok) throw new Error(data?.error || 'Update failed');
      closeEdit();
      await fetchBookings();
    } catch (e) {
      setSaveError(e?.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const serviceNameById = services.reduce((acc, s) => ({ ...acc, [s.id]: s.name }), {});

  if (!token) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
        <div className="w-full max-w-sm border border-zinc-800 bg-zinc-950/80 p-8">
          <h1 className="font-heading text-2xl font-black uppercase italic text-white mb-1">Admin</h1>
          <p className="text-sm text-zinc-400 mb-6">Sign in to manage bookings.</p>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Password</label>
              <input
                id="admin-password"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full px-4 py-3 bg-black border border-zinc-800 text-white placeholder-zinc-500 focus:outline-none focus:border-white transition-colors"
                autoComplete="current-password"
              />
            </div>
            {loginError && <p className="text-sm text-red-400">{loginError}</p>}
            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 bg-white text-black font-heading font-black uppercase italic text-sm tracking-tight hover:bg-zinc-200 transition-colors disabled:opacity-50"
            >
              {loginLoading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-12 md:py-16">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 mb-10">
          <h1 className="font-heading text-3xl md:text-4xl font-black uppercase italic tracking-tighter text-white">
            Booking Dashboard
          </h1>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="px-5 py-2.5 bg-white text-black font-heading font-black uppercase italic text-sm tracking-tight hover:bg-zinc-200 transition-colors disabled:opacity-50"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-5 py-2.5 border border-zinc-600 text-zinc-300 font-medium text-sm hover:border-white hover:text-white transition-colors"
            >
              Logout
            </button>
          </div>
        </div>

        {error && (
          <p className="mb-6 text-red-400" role="alert">
            {error}
          </p>
        )}

        <div className="border border-zinc-800 overflow-hidden">
          {loading ? (
            <div className="p-16 text-center text-zinc-500">Loading…</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-zinc-800 bg-zinc-950/50">
                  <tr>
                    <th className="px-4 py-4 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Name</th>
                    <th className="px-4 py-4 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Phone</th>
                    <th className="px-4 py-4 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Email</th>
                    <th className="px-4 py-4 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Service</th>
                    <th className="px-4 py-4 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Date</th>
                    <th className="px-4 py-4 text-xs font-semibold text-zinc-400 uppercase tracking-wider">Time</th>
                    <th className="px-4 py-4 text-xs font-semibold text-zinc-400 uppercase tracking-wider w-40">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-14 text-center text-zinc-500">
                        No bookings yet
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-zinc-900/50 transition-colors">
                        <td className="px-4 py-4 text-white font-medium">{b.customer_name}</td>
                        <td className="px-4 py-4 text-zinc-400">{b.customer_phone}</td>
                        <td className="px-4 py-4 text-zinc-400">{b.customer_email || '—'}</td>
                        <td className="px-4 py-4 text-zinc-400">{serviceNameById[b.service_id] || b.service_id}</td>
                        <td className="px-4 py-4 text-zinc-400">{formatDate(b.start)}</td>
                        <td className="px-4 py-4 text-zinc-400">{formatTime(b.start)}</td>
                        <td className="px-4 py-4 flex gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(b)}
                            className="px-3 py-1.5 text-xs font-semibold text-white border border-zinc-600 hover:border-white hover:bg-white/5 transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(b.id)}
                            disabled={deletingId === b.id}
                            className="px-3 py-1.5 text-xs font-semibold text-red-400 border border-red-900/50 hover:border-red-400 hover:bg-red-950/30 transition-colors disabled:opacity-50"
                          >
                            {deletingId === b.id ? '…' : 'Delete'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {editingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-title">
          <div className="border border-zinc-800 bg-zinc-950 max-w-md w-full p-6">
            <h2 id="edit-title" className="font-heading text-xl font-black uppercase italic text-white mb-6">Edit booking</h2>
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Name</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-4 py-3 bg-black border border-zinc-800 text-white focus:outline-none focus:border-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Phone</label>
                <input
                  type="text"
                  value={editForm.phone}
                  onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full px-4 py-3 bg-black border border-zinc-800 text-white focus:outline-none focus:border-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-4 py-3 bg-black border border-zinc-800 text-white focus:outline-none focus:border-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Service</label>
                <select
                  value={editForm.service}
                  onChange={(e) => setEditForm((f) => ({ ...f, service: e.target.value }))}
                  className="w-full px-4 py-3 bg-black border border-zinc-800 text-white focus:outline-none focus:border-white transition-colors"
                >
                  <option value="">Select service</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Date</label>
                <input
                  type="date"
                  value={editForm.date}
                  onChange={(e) => setEditForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full px-4 py-3 bg-black border border-zinc-800 text-white focus:outline-none focus:border-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Time</label>
                <input
                  type="time"
                  value={editForm.time}
                  onChange={(e) => setEditForm((f) => ({ ...f, time: e.target.value }))}
                  className="w-full px-4 py-3 bg-black border border-zinc-800 text-white focus:outline-none focus:border-white transition-colors"
                />
              </div>
              {saveError && <p className="text-sm text-red-400">{saveError}</p>}
              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-white text-black font-heading font-black uppercase italic text-sm tracking-tight hover:bg-zinc-200 transition-colors disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={closeEdit}
                  className="px-5 py-2.5 border border-zinc-600 text-zinc-400 font-medium text-sm hover:border-white hover:text-white transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
