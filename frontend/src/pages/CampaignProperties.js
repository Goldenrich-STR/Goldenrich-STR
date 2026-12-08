import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { campaignAPI } from '../services/campaignAPI';
import { getImageUrl, PROPERTY_IMAGE_PLACEHOLDER } from '../services/api';
import { offerDates } from '../components/CampaignOfferPopup';
import './CampaignProperties.css';

export default function CampaignProperties() {
  const { campaignId } = useParams();
  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let mounted = true;
    setLoading(true); setError(false);
    campaignAPI.publicList().then(rows => {
      if (mounted) setCampaign(rows.find(c => c.campaign_id === campaignId) || null);
    }).catch(() => { if (mounted) setError(true); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [campaignId]);

  return <main className="campaign-properties-page min-h-screen bg-[#faf9f5] px-4 pb-12 pt-6 sm:px-6 sm:pb-16">
    <div className="mx-auto max-w-6xl">
      <nav aria-label="Offer navigation" className="mb-6 flex items-center justify-between gap-4 border-b border-[#e4e7dc] pb-5">
        <Link to="/" className="text-sm font-semibold text-[#285446] hover:underline">← Back to home</Link>
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#647461]">X-Space360</span>
      </nav>
      {loading ? <div role="status" className="rounded-3xl border border-[#e4e7dc] bg-white p-8 text-[#354b42]">Loading offer properties...</div> : error ? <div role="alert" className="rounded-3xl border border-[#e4e7dc] bg-white p-8 text-[#354b42]">Could not load this offer. Please refresh.</div> : !campaign ? <div className="rounded-3xl border border-[#e4e7dc] bg-white p-8 text-[#354b42]">This offer has ended or is currently unavailable.</div> : <>
        <header className="relative overflow-hidden rounded-[28px] border border-[#dfe6d6] bg-gradient-to-br from-[#eef3e7] via-[#f4f6ee] to-[#fff9eb] p-6 sm:p-9 lg:p-10">
          <div className="relative grid items-center gap-7 md:grid-cols-[minmax(0,1fr)_220px]">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#647461]">A special offer · Selected properties</p>
              <h1 className="mt-4 break-words font-serif text-3xl font-semibold leading-tight text-[#24483d] sm:text-4xl lg:text-5xl">{campaign.name}</h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#5c6c60]">Select qualifying event dates to see the discounted property rate. Final availability and total are confirmed at checkout.</p>
              <div className="mt-5 inline-flex max-w-full flex-col rounded-xl border border-white bg-white/75 px-4 py-3">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#647461]">Event Dates</span>
                <span className="mt-1 text-sm font-semibold text-[#354b42]">{offerDates(campaign)}</span>
              </div>
              <Link to={'/offers/'+encodeURIComponent(campaign.campaign_id)+'/terms'} className="mt-4 block w-fit text-xs font-semibold text-[#526757] underline underline-offset-4 hover:text-[#24483d]">Offer terms & conditions →</Link>
            </div>
            <div className="campaign-hanging-offer rounded-2xl border p-5 text-center shadow-sm md:p-7">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#8b774e]">Your offer</p>
              <p className="mt-2 text-5xl font-extrabold tracking-tight text-[#285446] sm:text-6xl">{campaign.discount_percent}<span className="text-3xl">%</span></p>
              <p className="mt-1 text-sm font-bold uppercase tracking-[0.2em] text-[#285446]">OFF</p>
              <div className="my-4 border-t border-dashed border-[#d9d9c2]" />
              <p className="text-xs leading-relaxed text-[#647461]">On the property rate<br />for qualifying event dates</p>
            </div>
          </div>
        </header>
        <section aria-labelledby="offer-properties-title" className="mt-9">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#87917e]">Find your favourite</p><h2 id="offer-properties-title" className="mt-1 font-serif text-2xl text-[#24483d] sm:text-3xl">Properties in this offer</h2></div>
            <span className="rounded-full border border-[#e0e5d8] bg-white px-3 py-2 text-xs font-semibold text-[#647461]">{campaign.properties.length} {campaign.properties.length === 1 ? 'property' : 'properties'}</span>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {campaign.properties.map(p => <Link key={p.property_id} to={'/property/'+encodeURIComponent(p.property_id)} className="group overflow-hidden rounded-2xl border border-[#e2e6dc] bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#285446]">
              <div className="relative overflow-hidden">
                <img alt={p.title} loading="lazy" className="h-56 w-full object-cover transition duration-300 group-hover:scale-105 motion-reduce:transform-none" src={getImageUrl(typeof p.images?.[0] === 'string' ? p.images[0] : p.images?.[0]?.url || p.images?.[0]?.image_url) || PROPERTY_IMAGE_PLACEHOLDER} onError={e => { if (e.currentTarget.getAttribute('src') !== PROPERTY_IMAGE_PLACEHOLDER) e.currentTarget.src = PROPERTY_IMAGE_PLACEHOLDER; }} />
                <span className="absolute left-3 top-3 rounded-full border border-white/80 bg-[#fffdf5] px-3 py-2 text-xs font-bold text-[#285446] shadow-sm">{campaign.discount_percent}% OFF</span>
              </div>
              <div className="p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#87917e]">Included in this offer</p>
                <h3 className="mt-2 break-words text-lg font-bold text-[#24483d]">{p.title}</h3>
                <p className="mt-1 text-sm text-[#6c796d]">{p.city}</p>
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#eef0e9] pt-4">
                  <span className="text-sm font-bold text-[#285446]">Explore property</span>
                  <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f0f4e9] text-[#285446]">→</span>
                </div>
              </div>
            </Link>)}
          </div>
        </section>
      </>}
    </div>
  </main>;
}
