import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Loader2 } from 'lucide-react';

const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

type Service = { id: string; name: string; duration_min: number };
type BookingItem = {
  id: string;
  service_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  start: string;
  end: string;
  status: string;
};

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

const AdminDashboard: React.FC = () => {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    service_name: '',
    appointment_date: '',
    appointment_time: '',
  });

  const fetchBookings = useCallback(async () => {
    if (!apiBase) {
      setError('VITE_API_URL is not set.');
      setLoading(false);
      return;
    }
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/admin/bookings`);
      if (!res.ok) throw new Error(res.status === 401 ? 'Unauthorized' : `Failed to load bookings`);
      const data = await res.json();
      setBookings(data.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load bookings');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchServices = useCallback(async () => {
    if (!apiBase) return;
    try {
      const res = await fetch(`${apiBase}/api/services`);
      if (res.ok) {
        const data = await res.json();
        setServices(data.services || []);
      }
    } catch {
      setServices([]);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
    fetchServices();
  }, [fetchBookings, fetchServices]);

  const handleDelete = async (id: string) => {
    if (!apiBase || !confirm('Delete this booking?')) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${apiBase}/api/bookings/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `Delete failed`);
      }
      setBookings((prev) => prev.filter((b) => b.id !== id));
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiBase) {
      alert('VITE_API_URL is not set.');
      return;
    }
    const { customer_name, customer_phone, customer_email, service_name, appointment_date, appointment_time } = form;
    if (!customer_name.trim() || !customer_phone.trim() || !service_name || !appointment_date || !appointment_time) {
      alert('Please fill required fields: Name, Phone, Service, Date, Time.');
      return;
    }
    const serviceId = service_name;
    const startIso = `${appointment_date}T${appointment_time}:00`;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId,
          start: startIso,
          name: customer_name.trim(),
          phone: customer_phone.trim(),
          email: customer_email.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed`);
      setForm({ customer_name: '', customer_phone: '', customer_email: '', service_name: '', appointment_date: '', appointment_time: '' });
      fetchBookings();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add booking');
    } finally {
      setSubmitting(false);
    }
  };

  const serviceNameById: Record<string, string> = services.reduce((acc, s) => ({ ...acc, [s.id]: s.name }), {});

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-900">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-zinc-600 hover:text-zinc-900 text-sm font-medium mb-6"
        >
          <ArrowLeft size={16} /> Back to site
        </Link>

        <h1 className="text-2xl font-bold text-zinc-900 mb-8">Booking Dashboard</h1>

        {/* Add Booking form */}
        <section className="bg-white rounded-lg border border-zinc-200 p-6 mb-8 shadow-sm">
          <h2 className="text-lg font-semibold text-zinc-800 mb-4 flex items-center gap-2">
            <Plus size={20} /> Add Booking
          </h2>
          <form onSubmit={handleAddSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <input
              type="text"
              placeholder="Customer Name *"
              value={form.customer_name}
              onChange={(e) => setForm((f) => ({ ...f, customer_name: e.target.value }))}
              className="px-3 py-2 border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
            />
            <input
              type="text"
              placeholder="Phone *"
              value={form.customer_phone}
              onChange={(e) => setForm((f) => ({ ...f, customer_phone: e.target.value }))}
              className="px-3 py-2 border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
            />
            <input
              type="email"
              placeholder="Email (optional)"
              value={form.customer_email}
              onChange={(e) => setForm((f) => ({ ...f, customer_email: e.target.value }))}
              className="px-3 py-2 border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
            />
            <select
              value={form.service_name}
              onChange={(e) => setForm((f) => ({ ...f, service_name: e.target.value }))}
              className="px-3 py-2 border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 bg-white"
            >
              <option value="">Service *</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={form.appointment_date}
              onChange={(e) => setForm((f) => ({ ...f, appointment_date: e.target.value }))}
              className="px-3 py-2 border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
            />
            <input
              type="time"
              value={form.appointment_time}
              onChange={(e) => setForm((f) => ({ ...f, appointment_time: e.target.value }))}
              className="px-3 py-2 border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
            />
            <div className="sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white font-medium rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:opacity-50"
              >
                {submitting ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
                Add Booking
              </button>
            </div>
          </form>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </section>

        {/* Table */}
        <section className="bg-white rounded-lg border border-zinc-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 flex justify-center">
              <Loader2 size={32} className="animate-spin text-zinc-400" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-zinc-50 border-b border-zinc-200">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Customer Name</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Phone</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Email</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Service</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Date</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Time</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Booking ID</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider w-24">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-zinc-500">
                        No bookings yet.
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-zinc-50/50">
                        <td className="px-4 py-3 text-zinc-900">{b.customer_name}</td>
                        <td className="px-4 py-3 text-zinc-700">{b.customer_phone}</td>
                        <td className="px-4 py-3 text-zinc-700">{b.customer_email || '—'}</td>
                        <td className="px-4 py-3 text-zinc-700">{serviceNameById[b.service_id] || b.service_id}</td>
                        <td className="px-4 py-3 text-zinc-700">{formatDate(b.start)}</td>
                        <td className="px-4 py-3 text-zinc-700">{formatTime(b.start)}</td>
                        <td className="px-4 py-3 text-zinc-600 font-mono text-sm">{b.id.slice(0, 8)}…</td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => handleDelete(b.id)}
                            disabled={deletingId === b.id}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50"
                          >
                            {deletingId === b.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminDashboard;
