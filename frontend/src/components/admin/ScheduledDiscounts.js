import React, { useEffect, useState } from 'react';
import { campaignAPI } from '../../services/campaignAPI';
const initial = { name: '', start_date: '', end_date: '', discount_percent: '', property_ids: [], enabled: true, terms: '' };
export default function ScheduledDiscounts({ properties = [], selectedPropertyIds = [], targetTypes = [], onSaved }) {
  const [campaigns, setCampaigns] = useState([]);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(initial);
  const [propertySearch, setPropertySearch] = useState('');
  const searchText = propertySearch.trim().toLowerCase();
  const visibleProperties = properties.filter(p => !searchText ||
    [p.title, p.city, p.property_id].some(value => String(value || '').toLowerCase().includes(searchText)));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const refresh = async () => {
    try { setCampaigns(await campaignAPI.list()); setError(''); }
    catch { setError('Could not load campaigns. Refresh before saving.'); }
  };
  useEffect(() => { refresh(); }, []);
  const change = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const edit = c => { setEditId(c.campaign_id); setForm({ ...c, property_ids: [...c.property_ids] }); setMessage(''); };
  const cancel = () => { setEditId(null); setForm(initial); setMessage(''); };
  const save = async event => {
    event.preventDefault(); setMessage('');
    if (!form.property_ids.length || !form.name.trim() || !form.terms.trim() || !form.start_date || form.end_date < form.start_date || Number(form.discount_percent) <= 0 || Number(form.discount_percent) > 100) {
      setMessage('Provide campaign details, terms, valid dates and at least one property.'); return;
    }
    if (campaigns.some(c => c.campaign_id !== editId && form.start_date <= c.end_date && form.end_date >= c.start_date)) {
      setMessage('A group already exists for overlapping dates. Edit that group instead.'); return;
    }
    setBusy(true);
    try {
      await campaignAPI.save(editId, { name:form.name.trim(), start_date:form.start_date, end_date:form.end_date, discount_percent:Number(form.discount_percent), property_ids:form.property_ids, enabled:form.enabled, terms:form.terms.trim() });
      cancel(); await refresh(); if (onSaved) await onSaved(); setMessage('Campaign saved. Existing booking amounts and base prices remain unchanged.');
    } catch(e) { const d=e.response?.data?.detail; setMessage(typeof d==='string' ? d : 'Could not save. Refresh campaigns before retrying.'); await refresh(); }
    finally { setBusy(false); }
  };
  const importSelection = () => change('property_ids', [...new Set([...form.property_ids, ...properties.filter(p => selectedPropertyIds.includes(p.property_id) && (!targetTypes.length || targetTypes.includes(p.property_type))).map(p=>p.property_id)])]);
  return <section aria-label="Scheduled discounts" className="rounded-2xl border bg-white p-5 shadow-sm">
    <h3 className="text-lg font-bold">Scheduled Discount Campaigns</h3>
    <p className="mt-2 text-sm text-slate-600">One group per overlapping timeline. Edit its dates, discount, terms and properties here. Dates apply to stays/events, including both boundary dates. Offers expire automatically; saved bookings retain their original amounts.</p>
    {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    <button type="button" disabled={busy} onClick={refresh} className="my-3 font-bold text-blue-700">Refresh campaigns</button>
    <div className="space-y-3">{campaigns.map(c=><article key={c.campaign_id} className="rounded-xl border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><strong>{c.name}</strong><button type="button" disabled={busy} onClick={()=>edit(c)} className="font-bold text-blue-700">Edit campaign</button></div>
      <p className="text-sm">{c.discount_percent}% off · {c.start_date} to {c.end_date} · {c.enabled ? 'Enabled' : 'Disabled'}</p>
      <p className="mt-1 text-sm text-slate-600">{c.property_ids.map(id=>properties.find(p=>p.property_id===id)?.title || id).join(', ')}</p>
    </article>)}</div>
    <form onSubmit={save} className="mt-5 grid gap-3 sm:grid-cols-2">
      <h4 className="font-bold sm:col-span-2">{editId ? 'Edit campaign group' : 'New campaign group'}</h4>
      <label>Campaign name<input required maxLength={120} value={form.name} onChange={e=>change('name',e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
      <label>Discount %<input required type="number" min="0.01" max="100" step="0.01" value={form.discount_percent} onChange={e=>change('discount_percent',e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
      <label>Start date<input required type="date" value={form.start_date} onChange={e=>change('start_date',e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
      <label>End date<input required type="date" min={form.start_date || undefined} value={form.end_date} onChange={e=>change('end_date',e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
      <label className="sm:col-span-2">Offer terms and conditions<textarea required maxLength={6000} rows={4} value={form.terms} onChange={e=>change('terms',e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.enabled} onChange={e=>change('enabled',e.target.checked)} />Campaign enabled</label>
      <button type="button" disabled={busy} onClick={importSelection} className="font-bold text-blue-700">Add checked properties from table</button>
      <label className="sm:col-span-2">Search campaign properties<input type="search" value={propertySearch} onChange={e=>setPropertySearch(e.target.value)} placeholder="Search by property name, city or property ID" className="mt-1 w-full rounded-lg border p-2" /></label>
      <p role="status" className="text-sm text-slate-600 sm:col-span-2">Showing {visibleProperties.length} of {properties.length} live properties. {form.property_ids.length} selected; searching keeps your selections.</p>
      <fieldset className="max-h-56 overflow-auto rounded-lg border p-3 sm:col-span-2"><legend>Campaign properties ({form.property_ids.length})</legend>{visibleProperties.map(p=><label key={p.property_id} className="flex items-center gap-2 py-1"><input type="checkbox" checked={form.property_ids.includes(p.property_id)} onChange={e=>change('property_ids',e.target.checked ? [...new Set([...form.property_ids,p.property_id])] : form.property_ids.filter(id=>id!==p.property_id))} />{p.title}</label>)}{!visibleProperties.length && <p className="py-2 text-sm text-slate-600">No properties match your search.</p>}</fieldset>
      <button disabled={busy || !!error} type="submit" className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-50">{busy?'Saving...':editId?'Update campaign':'Save campaign'}</button>
      {editId && <button disabled={busy} type="button" onClick={cancel}>Cancel edit</button>}
    </form>
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </section>;
}
