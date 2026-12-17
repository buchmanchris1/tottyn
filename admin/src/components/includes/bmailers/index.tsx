"use client";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import MailboxQuotaCard from "@/components/common/mailbox-quota-card";
import PageUnavailable from "@/components/common/page-unavailable";
import CampaignProgressCard from "./campaign-progress-card";
import BmailerReviewList from "./review-list";
import BmailerResetButton from "./reset-button";
import BmailerSkeleton from "./bmailer-skeleton";
import { useMailProfiles } from "@/components/includes/mail-profiles/use-mail-profiles";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import FormDialogContent from "@/components/common/form-dialog-content";
import { shakeInvalidInputs } from "@/utils/shake-invalid-inputs";
import ConfirmationDialog from "@/components/common/confirmation-dialog";

const campaignActions = {
  start: { title: "Start bulk mailing?", description: "Begin sending emails to the selected leads.", label: "Start" },
  pause: { title: "Pause bulk mailing?", description: "Pause after the current mail completes.", label: "Pause" },
  resume: { title: "Resume bulk mailing?", description: "Continue bulk mailing the remaining leads in the pool.", label: "Resume" },
} as const;

type Config={profile:string;template:string;senderName:string;subject:string;target:string;remaining:boolean};
type Snapshot={
 deliveryHold:string|null;
 mailboxes:{id:string;name:string;provider:string;queued:number;sending:number;sent:number;review:number}[];
 pool:{leads:number;recipients:number};quota:{sent:number;limit:number;remaining:number};run:null|{id:string;mode:"single"|"multiple";status:"running"|"paused"|"completed"|"cancelled";target:number;sent:number;failed:number;elapsedMs:number;inFlight?:number;remaining:number;needsReview:number;campaigns:Config[]};review:{id:string;runId:string;serialNumber:string;recipient:string;campaignIndex:number;message:string|null;correspondentName:string|null}[]};
const empty=():Config=>({profile:"",template:"",senderName:"",subject:"",target:"",remaining:false});
async function call(path:string,method="GET",body?:unknown){const r=await fetch(`/api/bmailers/mailboxes${path}`,{method,headers:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data?.error?.message??"Bulk mail request failed.");return data;}
export default function MailboxBulkMailer(){
 const {data:options,failed:optionsFailed,refresh:refreshOptions}=useMailProfiles(); const [snapshot,setSnapshot]=useState<Snapshot|null>(null); const [unavailable,setUnavailable]=useState(false); const [loading,setLoading]=useState(true); const [mode,setMode]=useState<"single"|"multiple">("single"); const [scope,setScope]=useState<"pool"|"custom">("pool"); const [target,setTarget]=useState(""); const [campaigns,setCampaigns]=useState<Config[]>([empty(),empty()]); const [showSetup,setShowSetup]=useState(false); const [confirm, setConfirm] = useState<"start" | "pause" | "resume">(); const [submitting,setSubmitting]=useState(false); const [invalidFields,setInvalidFields]=useState<string[]>([]);
 const refresh=useCallback(async()=>{try{const data=await call("");setSnapshot(data);setUnavailable(false);}catch{setUnavailable(true);}finally{setLoading(false);}},[]);
 useEffect(()=>{void refresh();},[refresh]); useEffect(()=>{if(snapshot?.run?.status!=="running" && !snapshot?.run?.inFlight)return;const id=window.setInterval(()=>void refresh(),2000);return()=>clearInterval(id);},[snapshot?.run?.status,snapshot?.run?.inFlight,refresh]);
 const pool=snapshot?.pool.recipients??0; const requested=mode==="single"?(scope==="pool"?pool:Number(target)||0):campaigns.reduce((s,c)=>s+(c.remaining?0:Number(c.target)||0),0)+(campaigns.at(-1)?.remaining?Math.max(0,pool-campaigns.slice(0,-1).reduce((s,c)=>s+(Number(c.target)||0),0)):0); const actual=Math.min(requested,snapshot?.quota.remaining??0);
 function update(i:number,key:keyof Config,value:string|boolean){setCampaigns(old=>old.map((c,n)=>n===i?{...c,[key]:value}:c));}
 function setModeValue(v:"single"|"multiple"){setMode(v);setCampaigns(v==="multiple"?[empty(),empty()]:[empty()]);setScope("pool");setTarget("");}
  function validate(){if(!snapshot)return "Loading pool status.";if(!pool)return "There are no recipient emails in the lead pool.";if(!Number.isSafeInteger(requested)||requested<1||requested>pool)return `Choose a whole number from 1 to ${pool} available recipient emails.`;if(!snapshot.quota.remaining)return "The shared mailbox quota is full.";if(mode==="multiple"&&campaigns.length<2)return "Multiple Bulking needs at least two campaigns.";const visibleCampaigns=mode==="single"?campaigns.slice(0,1):campaigns;if(visibleCampaigns.some(c=>!c.profile||!c.template||!c.senderName||!c.subject))return "Complete all required campaign settings.";if(mode==="multiple"&&campaigns.some((c,i)=>c.remaining&&i!==campaigns.length-1))return "Only the last campaign can use the remaining emails.";return "";}
  function reviewCampaign(){const visibleCampaigns=mode==="single"?campaigns.slice(0,1):campaigns;const missing=visibleCampaigns.flatMap((c,i)=>(["profile","template","senderName","subject"] as const).filter(key=>!c[key]).map(key=>`${i}-${key}`));setInvalidFields(missing);if(missing.length){toast.error("Complete all required campaign settings.");requestAnimationFrame(()=>shakeInvalidInputs(document.querySelectorAll('[data-bmailer-field][aria-invalid="true"]')));return;}const error=validate();if(error){toast.error(error);return;}setShowSetup(false);setConfirm("start");}
 async function start(){const error=validate();if(error){toast.error(error);return;}setSubmitting(true);try{const list=mode==="single"?[{...campaigns[0],target:actual}]:campaigns.map(c=>({...c,target:c.remaining?undefined:Number(c.target)}));const result=await call("/run","POST",{mode,scope,target:scope==="custom"?Number(target):undefined,campaigns:list});setShowSetup(false);setConfirm(undefined);toast.success(result.capped?`Campaign started with ${result.target} emails, limited by today's quota.`:"Campaign started.");await refresh();}catch(e){toast.error(e instanceof Error?e.message:"Could not start campaign.");}finally{setSubmitting(false);}}
 async function action(action: "pause" | "resume") {
   if (!snapshot?.run || snapshot.run.status !== (action === "pause" ? "running" : "paused")) {
     toast.error("The campaign status has changed.");
     setConfirm(undefined);
     return;
   }
   setSubmitting(true);
   try {
     await call(`/run/${snapshot.run.id}`, "PATCH", { action });
     setConfirm(undefined);
     toast.success(action === "pause" ? "Campaign paused." : "Campaign resumed.");
     await refresh();
   } catch (error) {
     toast.error(error instanceof Error ? error.message : "Campaign action failed.");
   } finally {
     setSubmitting(false);
   }
 }
 async function reviewAction(id:string,a:"retry"|"delete"){try{await call(`/review/${id}${a==="retry"?"/retry":""}`,a==="retry"?"POST":"DELETE");toast.success(a==="retry"?"Email queued for retry.":"Lead removed from the pool.");await refresh();return true;}catch(e){toast.error(e instanceof Error?e.message:"Review action failed.");return false;}}
  const active=snapshot?.run; const isActive=active?.status==="running"||active?.status==="paused"; const campaignTargets=active?.campaigns?.map(c=>Number(c.target)||0)??[active?.target??0];
 if(loading)return <BmailerSkeleton/>;
 if(unavailable||!snapshot)return <PageUnavailable page="Mailbox BMailer" onRetry={()=>{setLoading(true);void refresh();}}/>;
  return <div className="space-y-6">
  {snapshot.deliveryHold && <Card className="space-y-3">
    <h3 className="font-semibold">Mailbox queues</h3>
    <p role="status" className="text-sm text-gray-600 dark:text-gray-300">{snapshot.deliveryHold}</p>
    {snapshot.mailboxes.map(mailbox => (
      <div key={mailbox.id} className="flex flex-wrap justify-between gap-2 border-t border-gray-200 pt-3 text-sm dark:border-gray-800">
        <span className="break-all font-medium">{mailbox.name} · {mailbox.provider} · {mailbox.id.slice(-6)}</span>
        <span>{mailbox.queued} queued · {mailbox.sending} sending · {mailbox.sent} sent · {mailbox.review} for review</span>
      </div>
    ))}
  </Card>}
  <MailboxQuotaCard sent={snapshot.quota.sent} limit={snapshot.quota.limit} showDailyLimit/><CampaignProgressCard target={active?.target??0} campaignType={active ? (active.mode==="multiple"?"existing":"live") : undefined} campaignTargets={active ? campaignTargets : undefined} sent={active?.sent??0} failed={active?.failed??0} needsReview={active?.needsReview??snapshot.review.length} running={active?.status==="running"} paused={active?.status==="paused"} elapsedMs={active?.elapsedMs} canStart={!snapshot.deliveryHold && active?.status!=="completed"} resetAction={<BmailerResetButton allowed={(active?.status==="completed"||active?.status==="paused")&&!active?.inFlight} onReset={()=>void refresh()}/>} onSetup={()=>setShowSetup(true)} onStop={() => setConfirm(active?.status === "paused" ? "resume" : "pause")}/>
 {snapshot.review.length>0&&<BmailerReviewList records={snapshot.review} onAction={reviewAction}/>}
  {showSetup&&<Dialog open onOpenChange={open=>{if(!open)setShowSetup(false)}}><FormDialogContent title="Send Bulk Email"><div className="mt-4 space-y-6">{!options&&<div role="status" className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">{optionsFailed?<span>Mail settings are unavailable. <button className="font-semibold text-brand-600" onClick={refreshOptions}>Retry loading settings</button></span>:"Loading saved mail settings…"}</div>}<div className="grid gap-3 sm:grid-cols-3"><Card variant="stat"><p>Leads in Pool</p><b className="text-2xl">{snapshot.pool.leads}</b></Card><Card variant="stat"><p>Emails in Pool</p><b className="text-2xl">{pool}</b></Card><Card variant="stat"><p>Mailbox Limit Remaining</p><b className="text-2xl">{snapshot.quota.remaining}</b></Card></div><div className="grid gap-4 sm:grid-cols-2"><Field><FieldLabel>Automation Type</FieldLabel><Select items={[{value:"single",label:"Single Bulking"},{value:"multiple",label:"Multiple Bulking"}]} value={mode} onValueChange={v=>v&&setModeValue(v as "single"|"multiple")}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="single">Single Bulking</SelectItem><SelectItem value="multiple">Multiple Bulking</SelectItem></SelectContent></Select></Field>{mode==="single"&&<Field><FieldLabel>Sending Scope</FieldLabel><Select items={[{value:"pool",label:"All Emails in Pool"},{value:"custom",label:"Custom Email Count"}]} value={scope} onValueChange={v=>v&&setScope(v as "pool"|"custom")}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="pool">Entire Lead Pool</SelectItem><SelectItem value="custom">Custom Email Count</SelectItem></SelectContent></Select></Field>}{mode==="single"&&scope==="custom"&&<Field><FieldLabel>Email Count <span className="text-red-500">*</span></FieldLabel><Input type="number" min={1} max={pool} value={target} onChange={e=>setTarget(e.target.value)}/></Field>}</div><div className="flex items-center justify-between"><h3 className="font-semibold">{mode==="single"?"Email Settings":"Campaign Allocations"}</h3>{mode==="multiple"&&<Button variant="outline" disabled={!options} onClick={()=>setCampaigns(c=>[...c,empty()])}>Add Campaign</Button>}</div>{campaigns.slice(0,mode==="single"?1:undefined).map((c,i)=><Card key={i} className="grid gap-4 sm:grid-cols-2"><h4 className="sm:col-span-2 font-medium">Campaign {i+1}</h4>{mode==="multiple"&&<Field><FieldLabel>Email Count <span className="text-red-500">*</span></FieldLabel><Input type="number" min={1} max={pool} disabled={c.remaining} value={c.target} onChange={e=>update(i,"target",e.target.value)}/></Field>}{([['profile','Profile',options?.profiles??[]],['template','Template',options?.templates??[]],['senderName','Sender Name',options?.['sender-names']??[]],['subject','Subject',options?.subjects??[]]] as const).map(([key,label,items])=><Field key={key} data-invalid={invalidFields.includes(`${i}-${key}`)}><FieldLabel>{label} <span className="text-red-500">*</span></FieldLabel><Select items={items.map(item=>({value:item.id,label:item.name}))} value={c[key]||null} onValueChange={v=>{if(!v)return;update(i,key,v);if(key==='profile'){const p=options?.profiles.find(x=>x.id===v);if(p){update(i,'template',p.template);update(i,'senderName',p.senderName);update(i,'subject',p.subject);}}}}><SelectTrigger data-bmailer-field={key} aria-invalid={invalidFields.includes(`${i}-${key}`)}><SelectValue placeholder="Choose an option"/></SelectTrigger><SelectContent>{items.map(item=><SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></Field>)}{mode==="multiple"&&i===campaigns.length-1&&i>0&&<label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300"><input type="checkbox" checked={c.remaining} onChange={e=>update(i,"remaining",e.target.checked)}/>Send remaining</label>}</Card>)}<DialogFooter variant="form"><Button variant="outline" className="w-full sm:w-40" onClick={()=>setShowSetup(false)}>Cancel</Button><Button className="w-full sm:w-40" disabled={submitting||isActive||!options} onClick={reviewCampaign}>Start</Button></DialogFooter></div></FormDialogContent></Dialog>}
 {confirm && <ConfirmationDialog
   open
   onOpenChange={(open) => {
     if (open) return;
     setConfirm(undefined);
     if (confirm === "start") setShowSetup(true);
   }}
   title={campaignActions[confirm].title}
   description={campaignActions[confirm].description}
   confirmLabel={campaignActions[confirm].label}
   confirmVariant={confirm === "pause" ? "destructive" : "default"}
   pending={submitting}
   onConfirm={() => void (confirm === "start" ? start() : action(confirm))}
 />}
 </div>;
}
