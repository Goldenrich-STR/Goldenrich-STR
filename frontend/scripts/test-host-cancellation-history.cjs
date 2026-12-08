const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const babel = require('@babel/core');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<div id="root"></div>', { url: 'https://uat.x-space360.in/host/bookings' });
global.window = dom.window; global.document = dom.window.document;
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { createRoot } = require('react-dom/client');
const act = React.act || require('react-dom/test-utils').act;
const booking = { booking_id: 'BOOK', property_id: 'PROP', booking_status: 'confirmed', cancellation_status: 'rejected',
  payment_status: 'paid', check_in_date: '2099-12-20', check_out_date: '2099-12-21', total_amount: 10384,
  property: { property_id: 'PROP', title: 'Host property', city: 'Nashik', images: [] },
  refund: { status: 'rejected', rejection_reason: 'Not eligible on check-in day' } };
const api = { getHostBookings: async () => ({ data: { bookings: [booking] } }) };
const filename = path.resolve(__dirname, '../src/pages/HostBookings.js');
const code = babel.transformSync(fs.readFileSync(filename, 'utf8'), { filename, babelrc: false, configFile: false,
  presets: [require.resolve('@babel/preset-react')], plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')] }).code;
const subject = new Module(filename, module); subject.filename = filename; subject.paths = module.paths;
subject.require = name => {
  if (name === 'react') return React;
  if (name === 'react-router-dom') return { useNavigate: () => () => {} };
  if (name.endsWith('/AuthContext')) return { useAuth: () => ({ user: { user_id: 'host' } }) };
  if (name.endsWith('/services/api')) return { bookingAPI: api, getImageUrl: v => v, aiCallAPI: { getMyCalls: async () => ({ data: { calls: [] } }) } };
  if (name === 'lucide-react') return new Proxy({}, { get: () => () => null });
  if (name.endsWith('/HostWorkspaceShell')) return { __esModule: true, default: ({ children }) => React.createElement('main', null, children) };
  if (name.endsWith('/HostSupportWidget') || name.endsWith('/BookedUnitPricing')) return { __esModule: true, default: () => null };
  throw new Error('Unexpected import '+name);
};
subject._compile(code, filename);
(async () => {
 const root = createRoot(document.getElementById('root'));
 await act(async () => root.render(React.createElement(subject.exports.default)));
 const select = [...document.querySelectorAll('select')].find(node => [...node.options].some(option => option.value === 'cancelled'));
 assert(select);
 await act(async () => { select.value = 'cancelled'; select.dispatchEvent(new window.Event('change', { bubbles: true })); });
 assert(document.body.textContent.includes('BOOK'));
 assert(document.body.textContent.includes('Cancellation request rejected'));
 assert(document.body.textContent.includes('Not eligible on check-in day'));
 assert(document.body.textContent.includes('Booking remains active.'));
 assert.equal(booking.booking_status, 'confirmed');
 await act(async () => root.unmount()); dom.window.close();
 console.log('Host cancellation history passed: rejected active booking remains visible under the cancellation filter with its reason.');
})().catch(error => { console.error(error); dom.window.close(); process.exitCode = 1; });
