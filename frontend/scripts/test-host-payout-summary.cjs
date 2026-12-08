const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const babel = require('@babel/core');
const file = path.resolve(__dirname, '../src/utils/hostPayoutSummary.js');
const subject = new Module(file, module);
subject._compile(babel.transformSync(fs.readFileSync(file,'utf8'),{babelrc:false,configFile:false,plugins:[require.resolve('@babel/plugin-transform-modules-commonjs')]}).code,file);
const { hostPayoutSummary, hostPayoutTrend } = subject.exports;
const rows = [450000,800000,800000].map((amount,i) => ({payout_id:'P'+i,booking_id:'B'+i,status:'needs_destination',gross_amount:amount,net_amount:amount,tds_amount:0,eligible_at:['2026-12-01','2026-11-30','2026-11-25'][i]}));
let result=hostPayoutSummary(rows);
assert.equal(result.totalGross,2050000);assert.equal(result.totalNet,2050000);assert.equal(result.upcomingNet,2050000);
assert.equal(result.totalTds,0);assert.equal(result.paidNet,0);assert.equal(result.upcomingCount,3);
assert.equal(hostPayoutTrend(rows).reduce((sum,row)=>sum+row.amount,0),2050000);
const mixed=[...rows,{status:'paid',gross_amount:10000,net_amount:9877,tds_amount:123},
 {status:'pending',gross_amount:20000,net_amount:20000,tds_amount:0,settlement_hold:true},
 {status:'failed',gross_amount:30000,net_amount:30000,tds_amount:0},
 {status:'pending',gross_amount:9999999,net_amount:9999999,booking:{booking_status:'cancelled'}}];
result=hostPayoutSummary(mixed);
assert.equal(result.paidNet,9877);assert.equal(result.upcomingNet,2050000);assert.equal(result.heldNet,20000);assert.equal(result.attentionNet,30000);
assert.equal(result.totalNet,result.paidNet+result.upcomingNet+result.heldNet+result.attentionNet);
assert.equal(hostPayoutSummary([{status:'pending',host_actual_value_amount:0,gross_amount:800000,net_amount:0,tds_amount:0}]).totalGross,0);
assert.equal(hostPayoutSummary([{status:'pending',gross_amount:999,net_amount:999,financial_review_required:true}]).upcomingNet,0);
assert.equal(hostPayoutSummary(Array.from({length:205},()=>({status:'pending',gross_amount:100,net_amount:100}))).upcomingNet,20500);
for (const name of ['HostPayouts','HostDashboard','HostPerformance']) babel.parseSync(fs.readFileSync(path.resolve(__dirname,'../src/pages/'+name+'.js'),'utf8'),{babelrc:false,configFile:false,sourceType:'module',parserOpts:{plugins:['jsx']}});
const page=fs.readFileSync(path.resolve(__dirname,'../src/pages/HostPayouts.js'),'utf8');
assert.doesNotMatch(page,/0\.10|0\.01|0\.90|Platform Commission \(10%\)|TDS Deducted \(1%\)/);
console.log('Host payout summary passed: Rs.20,500 sample, zero TDS, pending/held/failed/paid reconciliation, explicit zeros, >200 records and JSX parsing.');
