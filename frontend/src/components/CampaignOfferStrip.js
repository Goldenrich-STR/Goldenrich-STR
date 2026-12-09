import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { campaignAPI } from '../services/campaignAPI';
import { offerDates } from './CampaignOfferPopup';
import './CampaignOfferStrip.css';

export function selectCampaignOffer(campaigns, timestamp = Date.now()) {
  // Match the existing campaign API's India-local expiry date.
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date(timestamp));
  const value = type => parts.find(p => p.type === type)?.value;
  const today = `${value('year')}-${value('month')}-${value('day')}`;
  return campaigns.filter(c => c.campaign_id && c.name && c.enabled !== false && c.end_date >= today && c.properties?.length)
    .sort((a,b) => a.start_date.localeCompare(b.start_date))[0] || null;
}

export function useCampaignOffer() {
  const [campaigns, setCampaigns] = useState(() => campaignAPI.peekPublicList?.() || []);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let mounted = true, request = 0;
    const refresh = async (force = true) => {
      setNow(Date.now());
      const current = ++request;
      try {
        const items = await campaignAPI.publicList({ force });
        if (mounted && current === request) setCampaigns(Array.isArray(items) ? items : []);
      } catch { /* Keep the last offer on a temporary network failure; local expiry still applies. */ }
    };
    const visible = () => { if (!document.hidden) refresh(); };
    const focused = () => refresh();
    refresh(false);
    const timer = window.setInterval(() => { setNow(Date.now()); visible(); }, 60000);
    window.addEventListener('focus', focused);
    document.addEventListener('visibilitychange', visible);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', focused);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);
  return selectCampaignOffer(campaigns, now);
}

export default function CampaignOfferStrip({ campaign }) {
  if (!campaign) return null;
  return <aside className="landing-campaign-offer-slot" aria-label="Featured campaign">
    <div className="landing-campaign-offer-strip">
      <span className="landing-campaign-strip-discount">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 3h8l10 10-8 8L3 11Z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>
        {campaign.discount_percent}% OFF
      </span>
      <span className="landing-campaign-strip-name" title={campaign.name}>{campaign.name}</span>
      <span className="landing-campaign-strip-dates"><span>Event Dates</span>{offerDates(campaign)}</span>
      <Link to={'/offers/'+encodeURIComponent(campaign.campaign_id)} className="landing-campaign-strip-explore" aria-label={`Explore properties in ${campaign.name}`}>Explore <svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h16M14 5l7 7-7 7"/></svg></Link>
    </div>
  </aside>;
}
