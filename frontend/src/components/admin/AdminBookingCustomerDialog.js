import React, { useEffect, useRef, useState } from 'react';
export default function AdminBookingCustomerDialog({ propertyTitle, busy, error, onCancel, onSubmit }) {
  const [customer, setCustomer] = useState({ full_name: '', phone: '', email: '' });
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    setWaiting(false);
    if (!busy) return undefined;
    const timer = setTimeout(() => setWaiting(true), 5000);
    return () => clearTimeout(timer);
  }, [busy]);
  const panel = useRef(null);
  const submitting = useRef(false);
  const submit = async e => {
    e.preventDefault();
    if (busy || submitting.current) return;
    submitting.current = true;
    try { await onSubmit({ full_name:customer.full_name.trim(), email:customer.email.trim(), phone:customer.phone.trim() }); }
    finally { submitting.current = false; }
  };
  useEffect(() => {
    const previous = document.activeElement, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; panel.current?.querySelector('input')?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus?.(); };
  }, []);
  const key = e => {
    if (e.key === 'Escape' && !busy) { e.preventDefault(); onCancel(); }
    if (e.key === 'Tab') {
      const items = panel.current.querySelectorAll('input:not([disabled]),button:not([disabled])');
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  return <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm" onKeyDown={key}>
    <section ref={panel} role="dialog" aria-modal="true" aria-labelledby="admin-booking-customer-title" className="max-h-[90dvh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-6 shadow-xl">
      <h2 id="admin-booking-customer-title" className="text-xl font-bold">Book for a customer</h2>
      <p className="mt-2 text-sm text-slate-600">{propertyTitle}</p>
      <p className="mt-2 text-sm text-slate-600">Enter the customer's details for booking confirmation and payment receipt. For an existing guest, use the email and mobile from the same account. New customers receive a guest profile; existing account details are not changed.</p>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <label className="block text-sm font-semibold">Customer name<input autoComplete="off" required minLength={2} maxLength={120} value={customer.full_name} disabled={busy} onChange={e => setCustomer({ ...customer, full_name:e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
        <label className="block text-sm font-semibold">Mobile number<input type="tel" autoComplete="off" required minLength={8} maxLength={30} placeholder="Mobile number with country code" value={customer.phone} disabled={busy} onChange={e => setCustomer({ ...customer, phone:e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
        <label className="block text-sm font-semibold">Email address<input type="email" autoComplete="off" required maxLength={254} value={customer.email} disabled={busy} onChange={e => setCustomer({ ...customer, email:e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
        {busy && <p role="status" aria-live="polite" className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><span aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-800" />{waiting ? 'Still waiting for the payment gateway. Please keep this window open.' : 'Preparing secure checkout…'}</p>}
        {!busy && error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{typeof error === 'string' ? error : 'Please check the customer details and retry.'}</p>}
        <p className="text-xs text-slate-500">Continue to the normal payment checkout. A booking is confirmed only after the payment is verified.</p>
        <div className="flex flex-wrap justify-end gap-3"><button type="button" disabled={busy} onClick={onCancel} className="rounded-lg border px-4 py-3">Cancel</button><button type="submit" disabled={busy} className="rounded-lg bg-emerald-800 px-4 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Creating booking...' : 'Continue to payment'}</button></div>
      </form>
    </section>
  </div>;
}
