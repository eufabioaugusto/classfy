// Exercise the actual Edge entrypoints with in-memory adapters. No provider calls.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { runInNewContext } from "node:vm";

const project = "abcdefghijklmnopqrst";
const origin = "https://classfy-review.vercel.app";
const env = {
  CLASSFY_ENV: "preview", CLASSFY_PREVIEW_PROJECT_ID: project, CLASSFY_PREVIEW_ORIGIN: origin,
  SUPABASE_URL: "https://" + project + ".supabase.co", STRIPE_SECRET_KEY: "sk_test_fixture",
  STRIPE_WEBHOOK_SECRET: "fixture", STRIPE_STANDARD_MONTHLY_V2_PRICE_ID: "price_fixture",
};
const quote = { id: "quote", subscriber_id: "owner", plan: "standard", period: "monthly", installments: 1, price_cents: 990 };
const metadata = { classfy_checkout_id: quote.id, user_id: quote.subscriber_id };
const subscription = { id: "sub_fixture", metadata, livemode: false, cancel_at_period_end: false,
  items: { data: [{ price: { id: "price_fixture" }, current_period_end: 1800000000 }] } };
const calls = [];
const events = new Set();
let current = null;
const db = {
  auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) },
  from(table) {
    const query = {
      select:()=>query, eq:()=>query, is:()=>query, gt:()=>query,
      single:async()=>({data:table==="classfy_checkouts" ? quote : table==="profiles" ? {plan:"free"} : current}),
      maybeSingle:async()=>({data:current}),
      insert:async row=>{
        assert.equal(table,"stripe_events_processed");
        if(events.has(row.event_id)) return {error:{code:"23505"}};
        events.add(row.event_id); return {error:null};
      },
      delete:()=>({eq:async(_,id)=>{events.delete(id);return {error:null};}}),
    };
    return query;
  },
  async rpc(name,args) {
    calls.push({name,args});
    if (name==="classfy_settle_payment") current={checkout_id:quote.id,subscription_id:subscription.id};
    if (name==="classfy_reverse_invoice") return {data:{matched:true}};
    if (name==="classfy_cancel") return {data:"2027-01-01"};
    return {data:{}};
  },
};
class Stripe {
  prices={retrieve:async()=>({id:"price_fixture",active:true,livemode:env.CLASSFY_ENV==="production",currency:"brl",unit_amount:990,recurring:{interval:"month",interval_count:1}})};
  checkout={sessions:{create:async options=>{
    const live = env.CLASSFY_ENV==="production";
    const callback=live ? "https://www.classfy.com.br/planos" : env.SUPABASE_URL+"/functions/v1/classfy-checkout-return";
    assert.equal(options.success_url,callback+"?checkout=returned");
    assert.equal(options.cancel_url,callback+"?checkout=canceled");
    assert.equal(options.subscription_data.metadata.classfy_checkout_id,quote.id);
    const id = live ? "cs_live_fixture" : "cs_test_fixture";
    return {id,livemode:live,url:"https://checkout.stripe.com/c/pay/"+id};
  }}};
  subscriptions={retrieve:async()=>subscription, update:async()=>({...subscription,cancel_at_period_end:true})};
  webhooks={constructEventAsync:async(body,signature)=>{
    if(signature!=="fixture") throw Error("invalid");
    return JSON.parse(body);
  }};
  paymentIntents={retrieve:async()=>({latest_charge:{balance_transaction:{fee:90}}})};
}
async function entry(name) {
  let endpoint;
  const serve=handler=>{endpoint=handler;};
  const bundle=await build({
    entryPoints:["supabase/functions/"+name+"/index.ts"],bundle:true,write:false,platform:"neutral",format:"iife",
    plugins:[{name:"offline-fixtures",setup(builder){
      builder.onResolve({filter:/^https:\/\//},args=>({path:args.path,namespace:"fixtures"}));
      builder.onLoad({filter:/.*/,namespace:"fixtures"},args=>{
        if(args.path.includes("stripe@")) return {contents:"export default globalThis.Stripe"};
        if(args.path.includes("supabase-js@")) return {contents:"export const createClient = () => globalThis.db"};
        if(args.path.includes("/http/server.ts")) return {contents:"export const serve = globalThis.Deno.serve"};
        throw Error("Unsupported import");
      });
    }}],
  });
  runInNewContext(bundle.outputFiles[0].text, {
    Deno:{env:{get:name=>env[name]},serve},db,Stripe,Response,Request,URL,console:{log(){},warn(){},error(){}},
  });
  return endpoint;
}
const checkout=await entry("classfy-checkout");
const checkoutReturn=await entry("classfy-checkout-return");
for (const result of ["returned","canceled"]) {
  const response=await checkoutReturn(new Request("https://example.invalid/?checkout="+result));
  assert.equal(response.status,200);
  assert.match(await response.text(),/aba da Classfy/);
}
assert.equal((await checkoutReturn(new Request("https://example.invalid/",{method:"POST"}))).status,405);
const cancel=await entry("classfy-cancel");
const webhook=await entry("stripe-webhook");
const request=(source=origin)=>new Request("http://127.0.0.1/",{method:"POST",headers:{origin:source,authorization:"Bearer fixture"},body:JSON.stringify({checkoutId:quote.id})});
assert.equal((await checkout(request("https://classfy.com.br"))).status,403);
assert.equal((await checkout(request())).status,200);
const event=(id,type,object,signature="fixture",livemode=false)=>webhook(new Request("http://127.0.0.1/",{
  method:"POST",headers:{"stripe-signature":signature},body:JSON.stringify({id,type,livemode,data:{object}}),
}));
const invoice={id:"invoice",subscription:subscription.id,payment_intent:"payment",currency:"brl",status:"paid",
  amount_paid:990,status_transitions:{paid_at:1797000000},total_tax_amounts:[]};
assert.equal((await event("invalid","invoice.payment_succeeded",invoice,"invalid")).status,400);
assert.equal((await event("live","invoice.payment_succeeded",invoice,"fixture",true)).status,400);
assert.equal(calls.length,0);
assert.equal((await event("paid","invoice.payment_succeeded",invoice)).status,200);
assert.equal((await event("paid","invoice.payment_succeeded",invoice)).status,200);
assert.equal(calls.length,1);
assert.equal(calls[0].name,"classfy_settle_payment");
assert.equal(calls[0].args.p_payment,"payment");
assert.equal(calls[0].args.p_net,900);
assert.equal((await checkout(request())).status,409);
const charge={payment_intent:"payment",amount_refunded:250,invoice:"invoice"};
assert.equal((await event("refund","charge.refunded",charge)).status,200);
assert.equal((await event("dispute","charge.dispute.created",{charge,amount:740})).status,200);
assert.equal(calls[1].name,"classfy_reverse_invoice");
assert.equal(calls[1].args.p_amount,250);
assert.equal(calls[2].args.p_kind,"chargeback");
assert.equal((await cancel(request())).status,200);
assert.equal(calls[3].name,"classfy_cancel");
console.log("OK Edge com adaptadores locais · origem, modo de teste, pagamento, deduplicação, reembolso, disputa e cancelamento");

// Live-shaped fixtures never leave the local adapters.
delete env.CLASSFY_PREVIEW_PROJECT_ID;
delete env.CLASSFY_PREVIEW_ORIGIN;
Object.assign(env,{CLASSFY_ENV:"production",SUPABASE_URL:"https://jeqezibfollsvdknfebj.supabase.co",STRIPE_SECRET_KEY:"sk_live_fixture"});
current=null;
const official = () => request("https://www.classfy.com.br");
assert.equal((await checkout(official())).status,503);
env.CLASSFY_CHECKOUT_ENABLED="true";
assert.equal((await checkout(request())).status,503);
const session = await checkout(official());
assert.equal(session.status,200);
assert.match((await session.json()).url,/cs_live_fixture$/);
assert.equal((await event("wrong-mode","invoice.payment_succeeded",invoice)).status,400);
subscription.livemode=true;
assert.equal((await event("live-paid","invoice.payment_succeeded",invoice,"fixture",true)).status,200);
assert.equal((await cancel(official())).status,200);
env.STRIPE_SECRET_KEY="sk_test_fixture";
assert.equal((await checkout(official())).status,503);
env.STRIPE_SECRET_KEY="sk_live_fixture";
env.SUPABASE_URL="https://"+project+".supabase.co";
assert.equal((await checkout(official())).status,503);
console.log("OK produção simulada · bloqueio por configuração, origem, conta, cobrança e cancelamento");
