import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { classfyPrices } from "../supabase/functions/_shared/classfy-billing.ts";

const status = JSON.parse(execFileSync("supabase", ["status","--workdir","staging/local","-o","json"], {
  env:{ ...process.env,DOCKER_HOST:`unix://${homedir()}/.colima/classfy/docker.sock` },stdio:["ignore","pipe","ignore"],
}));
assert.equal(status.API_URL,"http://127.0.0.1:55321");
const client = key => createClient(status.API_URL,key,{auth:{persistSession:false,autoRefreshToken:false}});
const db = client(status.SERVICE_ROLE_KEY);
const run = randomUUID().slice(0,8);
async function value(query) {
  const {data,error} = await query;
  if (error) throw Error(error.message);
  return data;
}
async function signup(role) {
  const api = client(status.PUBLISHABLE_KEY || status.ANON_KEY);
  const email = role+"-"+run+"@example.invalid";
  const {session,user} = await value(api.auth.signUp({email,password:randomUUID(),options:{data:{display_name:role}}}));
  assert.ok(session);
  const edge = async (action, body={}) => {
    const response=await fetch("http://127.0.0.1:3218/__classfy/"+action,{
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify(body)
    });
    if (!response.ok) throw Error(action+" "+response.status);
    return response.json();
  };
  return {api,user,edge};
}
async function apply(role) {
  const response=await fetch("http://127.0.0.1:3219/api/creator-application",{
    method:"POST",headers:{origin:"http://127.0.0.1:3219","content-type":"application/json"},
    body:JSON.stringify({name:role,email:role+"-"+run+"@example.invalid",niche:"Educação",followers_range:"Até 1k",social_url:"https://example.invalid",pitch:"Proposta de homologação"})
  });
  assert.equal(response.status,201);
}
async function main() {
  const admin=await signup("admin");
  await value(db.from("user_roles").insert({user_id:admin.user.id,role:"admin"}));
  await apply("curado");
  const curado=await signup("curado");
  const remoto=await signup("remoto");
  await apply("remoto");
  for (const [creator,modality] of [[curado,"curado"],[remoto,"perfil_creator"]]) {
    const request=await value(admin.api.from("creator_requests").select("id,waitlist_id").eq("user_id",creator.user.id).single());
    assert.ok(request.waitlist_id);
    await value(admin.api.rpc("classfy_review_creator",{p_request:request.id,p_modality:modality,p_reason:"Homologação local"}));
    creator.code=await value(creator.api.rpc("get_or_create_referral_link",{p_user_id:creator.user.id}));
  }
  console.log("OK cadastro, candidatura antes/depois do cadastro, aprovação e links");
  const piece=async (owner,title,visibility="pro",tier=null,format=null) => {
    const {mediaAssetId}=await owner.edge("video-create-upload");
    const content=await value(db.from("contents").insert({title,content_type:format==="podcast"?"podcast":format?"short":"aula",sample_format:format,creator_id:owner.user.id,
      media_asset_id:mediaAssetId,video_provider:"mock",visibility,minimum_tier:tier,status:"pending"}).select("id").single());
    await value(db.from("media_assets").update({content_id:content.id}).eq("id",mediaAssetId));
    return {id:content.id,mediaAssetId};
  };
  const approve = (item,kind) => value(admin.api.rpc("classfy_approve_piece",{p_piece:item.id,p_kind:kind}));
  const first=await piece(remoto,"Episódio");
  await assert.rejects(approve(first,"probation"));
  await approve(first,"episode");
  for (let i=0;i<3;i++) {
    const item=await piece(remoto,"Probação "+i);
    assert.equal((await approve(item,"probation")).probation,i+1);
  }
  const long=await piece(remoto,"Masterclass");
  const result=await approve(long,"long");
  assert.ok(result.expires_at);
  const free=await signup("free");
  await assert.rejects(free.edge("video-playback",{ ...long, deviceKey: "a".repeat(64) }));
  for (const format of ["trailer","vlog","cut","podcast"]) {
    const sample=await piece(curado,format,"free",null,format);
    await approve(sample,"long");
    assert.equal((await free.edge("video-playback",{ ...sample, deviceKey: "a".repeat(64) })).source.type,"mp4");
  }
  const gated=[];
  for (const tier of ["fundador","standard","plus","premium"]) {
    const item=await piece(curado,"Acesso "+tier,"pro",tier);
    await approve(item,"long");
    gated.push(item);
  }
  console.log("OK episódio, três peças, janela, bloqueio Free e Mux simulado");
  const catalog=await value(db.from("classfy_prices").select("*"));
  assert.equal(catalog.length,8);
  for (const price of catalog) {
    assert.equal(price.cents,classfyPrices[price.plan][price.period]);
    const buyer=await signup(price.plan+"-"+price.period);
    const quote=await value(buyer.api.rpc("classfy_checkout",{p_plan:price.plan,p_period:price.period,
      p_installments:price.period==="annual"?12:1,p_code:curado.code,p_click:remoto.code,p_clicked_at:new Date().toISOString()}));
    const payment=await buyer.edge("classfy-checkout",{checkoutId:quote.id});
    assert.equal(payment.creator_cents,Math.round(price.cents*.30));
    assert.equal((await buyer.edge("classfy-checkout",{checkoutId:quote.id})).duplicate,true);
    assert.equal((await buyer.edge("video-playback",{ ...long, deviceKey: "a".repeat(64) })).source.type,"mp4");
    for (const [index,item] of gated.entries()) {
      const expected=index<=["fundador","standard","plus","premium"].indexOf(price.plan === "fundador" ? "standard" : price.plan);
      assert.equal(await value(buyer.api.rpc("classfy_my_access",{p_item:item.id})),expected);
    }
    assert.equal(await value(db.rpc("classfy_can_watch",{p_item:long.id,p_user:buyer.user.id,p_at:result.expires_at})),false);
    if (price.period==="annual") {
      const renewal=await buyer.edge("classfy-renew",{checkoutId:quote.id});
      assert.equal(renewal.creator_cents,Math.round(price.cents*.15));
    }
    await buyer.edge("classfy-cancel");
    await assert.rejects(buyer.edge("classfy-renew",{checkoutId:quote.id}));
    assert.equal((await buyer.edge("video-playback",{ ...long, deviceKey: "a".repeat(64) })).source.type,"mp4");
  }
  console.log("OK oito preços, 12x, código prevalece, replay, renovação, cancelamento e acesso até vencimento");
  const referred=await signup("indicado");
  const quote=await value(referred.api.rpc("classfy_checkout",{p_plan:"standard",p_period:"monthly",p_installments:1,
    p_click:remoto.code,p_clicked_at:new Date().toISOString()}));
  const events=await Promise.all(Array.from({length:4},()=>referred.edge("classfy-checkout",{checkoutId:quote.id})));
  assert.equal(events.filter(event=>!event.duplicate).length,1);
  assert.equal(events.find(event=>!event.duplicate).creator_cents,498);
  assert.equal((await referred.edge("classfy-renew",{checkoutId:quote.id})).creator_cents,498);
  const base=await Promise.all(Array.from({length:4},()=>value(free.api.rpc("classfy_base_award"))));
  assert.ok(base.every(points=>points===5));
  const prizes=await Promise.all(Array.from({length:4},(_,i)=>value(admin.api.rpc("classfy_prize",{p_user:free.user.id,p_reference:run+"-prize-"+i}))));
  assert.equal(prizes.reduce((a,b)=>a+b,0),500);
  await assert.rejects(value(free.api.rpc("classfy_prize",{p_user:free.user.id,p_reference:run+"-unauthorized"})));
  const issued=await value(free.api.from("classfy_point_awards").select("points"));
  assert.equal(issued.length,2);
  const invoice=await value(db.from("classfy_invoices").select("invoice_id").eq("subscription_id","mock-"+quote.id)
    .order("paid_at",{ascending:true}).limit(1).single());
  const reversal={p_payment:"payment:"+invoice.invoice_id,p_invoice:invoice.invoice_id,
    p_event:"refund:"+run,p_kind:"refund",p_amount:2490};
  const refunded=await Promise.all(Array.from({length:3},()=>value(db.rpc("classfy_reverse_invoice",reversal))));
  assert.equal(refunded.filter(event=>!event.duplicate).length,1);
  assert.equal(refunded.find(event=>!event.duplicate).creator_delta,498);
  assert.equal((await value(remoto.api.from("classfy_wallet_points").select("points")))[0].points,0);
  assert.equal((await value(remoto.api.from("classfy_creator_monthly_report").select("creator_cents")))
    .reduce((sum,row)=>sum+Number(row.creator_cents),0),498);
  await assert.rejects(value(free.api.rpc("classfy_reverse_invoice",reversal)));
  console.log("OK estorno por pagamento, crédito líquido do creator, Points e duplicação simultânea");
  const report=await value(curado.api.from("classfy_creator_monthly_report").select("*"));
  assert.ok(report.length>0);
  assert.ok(report.every(row=>row.creator_id===curado.user.id));
  const awards=await value(curado.api.from("classfy_point_awards").select("*"));
  assert.ok(awards.reduce((n,a)=>n+a.points,0)>=1000);
  const withdraw=amount=>value(curado.api.rpc("request_withdrawal",{p_amount:amount,p_pix_key:"pix-ficticio@example.invalid"}));
  await assert.rejects(withdraw(10));
  await curado.edge("classfy-verify-identity");
  await assert.rejects(withdraw(9.99));
  assert.ok((await withdraw(10)).request_id);
  console.log("OK relatório, Points, concorrência, teto diário, identidade e solicitação de Pix fictícia");
  const mock=await fetch("http://127.0.0.1:3218/__classfy/mock.mp4");
  assert.equal(mock.status,200);
  assert.ok((await mock.arrayBuffer()).byteLength>0);
  const unauth=await fetch("http://127.0.0.1:3218/__classfy/classfy-checkout",{method:"POST"});
  assert.equal(unauth.status,401);
  console.log("OK mídia local e rejeição de checkout anônimo");
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
