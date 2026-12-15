const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module'),vm=require('vm');
const {JSDOM}=require('jsdom');const dom=new JSDOM('<div id="root"></div>',{url:'https://uat.x-space360.in/property/p1'});
global.window=dom.window;global.document=dom.window.document;Object.defineProperty(global,'navigator',{value:dom.window.navigator,configurable:true});global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{createRoot}=require('react-dom/client');const act=React.act||require('react-dom/test-utils').act;
function compile(rel,deps={}){const file=path.resolve(__dirname,'../src/'+rel);const code=require('@babel/core').transformSync(fs.readFileSync(file,'utf8'),{babelrc:false,configFile:false,presets:[require.resolve('@babel/preset-react')],plugins:[require.resolve('@babel/plugin-transform-modules-commonjs')]}).code;const m=new Module(file,module);m.paths=module.paths;m.require=n=>deps[n]||require(n);m._compile(code,file);return m.exports.default;}
async function fill(el,value){await act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new window.Event('input',{bubbles:true}));el.dispatchEvent(new window.Event('change',{bubbles:true}));});}
(async()=>{
 const Dialog=compile('components/admin/AdminBookingCustomerDialog.js');let root=createRoot(document.getElementById('root'));let submitted;
 await act(async()=>root.render(React.createElement(Dialog,{propertyTitle:'Test property',onSubmit:c=>{submitted=c;},onCancel:()=>{}})));
 const inputs=document.querySelectorAll('input');await fill(inputs[0],' Customer Name ');await fill(inputs[1],'+919876543210');await fill(inputs[2],'customer@example.com');
 await act(async()=>document.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.deepEqual(submitted,{full_name:'Customer Name',phone:'+919876543210',email:'customer@example.com'});
 await act(async()=>root.render(React.createElement(Dialog,{busy:true,error:'Contact conflict',onCancel:()=>{},onSubmit:()=>{}})));assert(document.querySelector('button[type=submit]').disabled);assert(document.querySelector('[role="status"]'));assert(!document.body.textContent.includes('Contact conflict'));
 await act(async()=>root.render(React.createElement(Dialog,{busy:false,error:'Contact conflict',onCancel:()=>{},onSubmit:()=>{}})));assert(document.body.textContent.includes('Contact conflict'));
 await act(async()=>root.unmount());
 // Execute the actual property-page booking action with controlled dependencies.
 const source=fs.readFileSync(path.resolve(__dirname,'../src/pages/PropertyDetail.js'),'utf8');
 const action=source.slice(source.indexOf('  const handleBookNow ='),source.indexOf('  const handleBookNowWithQuotation ='));
 const calls=[];const context={user:{role:'admin'},propertyUnits:[],selectedUnitId:null,property:{category:'residential',title:'Test'},checkIn:'2030-01-01',checkOut:'2030-01-02',numberOfNights:1,nights:1,maxGuests:4,guests:2,chargeableGuests:2,id:'p1',isHourlyCommercial:false,selectedSlot:undefined,foodPreference:'veg',navigate:p=>calls.push(['navigate',p]),setBooking:()=>{},setBookingError:()=>{},setAdminPaymentType:()=>{},setAdminCustomerOpen:b=>calls.push(['dialog',b]),bookingAPI:{createAssistedBooking:async p=>{calls.push(['admin',p]);return {data:{booking_id:'BK1'}};},createBooking:async p=>{calls.push(['guest',p]);return {data:{booking_id:'BK1'}};}}};
 const book=vm.runInNewContext(action+';handleBookNow;',context);await book(null,'full');assert(calls.some(c=>c[0]==='dialog'));assert(!calls.some(c=>c[0]==='admin'));
 await book(null,'full',submitted);assert.deepEqual(calls.find(c=>c[0]==='admin')[1].customer,submitted);assert(calls.some(c=>c[0]==='navigate'&&c[1].startsWith('/admin/assisted-booking/confirmation')));
 context.user={role:'guest'};await book(null,'full');assert(calls.some(c=>c[0]==='guest'));assert(!('customer' in calls.find(c=>c[0]==='guest')[1]));
 // The actual checkout must prefill and invoice the customer, never the administrator.
 root=createRoot(document.getElementById('root'));let options,invoiceCustomer,navigation;
 const booking={booking_id:'BK1',property_id:'p1',booking_status:'soft_lock',payment_status:'pending',total_amount:1298,paid_amount:0,base_amount:1000,service_fee:100,taxes:198,check_in_date:'2030-01-01',check_out_date:'2030-01-02',soft_lock_expires_at:'2030-01-01T00:00:00Z',razorpay_order_id:'order1',guest_contact:submitted};
 window.Razorpay=class{constructor(o){options=o;}on(){}open(){}};
 const api={getBookingDetails:async()=>({data:booking}),getPaymentConfig:async()=>({data:{is_mock:false,key_id:'rzp_test_fake'}}),confirmPayment:async()=>{booking.booking_status='confirmed';booking.payment_status='paid';booking.paid_amount=1298;}};
 const Checkout=compile('pages/BookingConfirmation.js',{'react-router-dom':{useNavigate:()=>p=>{navigation=p;},useSearchParams:()=>[new URLSearchParams('booking_id=BK1')]},'../contexts/AuthContext':{useAuth:()=>({user:{role:'admin',full_name:'ADMIN NAME',email:'admin@example.com',phone:'9999999999'}})},'../services/api':{bookingAPI:api,propertyAPI:{getProperty:async()=>({data:{title:'Test property'}})},couponAPI:{getPropertyCoupons:async()=>({data:{coupons:[]}})},loadRazorpaySdk:async()=>true},'../utils/bookingInvoice':{getCustomerBookingAmounts:()=>({taxable:1100,taxes:198}),downloadCustomerBookingInvoice:(b,p,c)=>{invoiceCustomer=c;}},'../utils/refundPolicyContent':{REFUND_POLICY_SUMMARY:'Policy'},'../components/BookedUnitPricing':{__esModule:true,default:()=>null},'lucide-react':new Proxy({},{get:()=>()=>null})});
 await act(async()=>root.render(React.createElement(Checkout)));assert(document.body.textContent.includes('Booking for Customer Name'));
 await act(async()=>document.querySelector('[data-testid="pay-now-btn"]').click());assert.deepEqual(options.prefill,{name:submitted.full_name,email:submitted.email,contact:submitted.phone});
 await act(async()=>options.handler({razorpay_order_id:'order1',razorpay_payment_id:'pay1',razorpay_signature:'sig'}));
 await act(async()=>document.querySelector('[data-testid="download-booking-invoice-btn"]').click());assert.deepEqual(invoiceCustomer,submitted);
 await act(async()=>document.querySelector('[data-testid="view-bookings-btn"]').click());assert.equal(navigation,'/admin/bookings');
 await act(async()=>root.unmount());dom.window.close();console.log('Admin-assisted booking UI passed: customer form, admin/guest routing, customer payment prefill and invoice, booking operations navigation.');
})().catch(e=>{console.error(e);process.exitCode=1;dom.window.close();});

