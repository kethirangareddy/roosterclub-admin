import { Fragment, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { RefreshCw, Upload } from 'lucide-react';
import { Empty, Loading, UserLink, inr } from '../ui';

// WhatsApp invite batches: how many people from each sent list made a
// Rooster Club account AFTER the message. Matched by phone number, so it
// counts sign-ups (Play Store installs alone can't be tied to a person).
type Row={ batch:string; template:string|null; sent_at:string; sent:number; joined:number; joined_24h:number; cost:number|null; cost_per_join:number|null };

function fmt(iso:string){ return new Date(iso).toLocaleString('en-IN',{ day:'numeric', month:'short', hour:'numeric', minute:'2-digit' }); }

export default function WaBatches(){
  const [rows,setRows]=useState<Row[]>([]);
  const [loading,setLoading]=useState(true);
  const [open,setOpen]=useState<string|null>(null);
  const [joiners,setJoiners]=useState<any[]|null>(null);
  const [adding,setAdding]=useState(false);
  const [busy,setBusy]=useState(false);
  const [form,setForm]=useState({ batch:'', template:'rc_app_download_te', sentAt:'', cost:'0.863' });
  const [phones,setPhones]=useState<string[]>([]);
  const fileRef=useRef<HTMLInputElement>(null);

  async function load(){
    setLoading(true);
    const { data, error }=await supabase.rpc('admin_wa_batch_stats');
    if(error) alert('Could not load batches: '+error.message);
    setRows((data||[]).map((r:any)=>({ ...r, sent:Number(r.sent), joined:Number(r.joined), joined_24h:Number(r.joined_24h),
      cost:r.cost==null?null:Number(r.cost), cost_per_join:r.cost_per_join==null?null:Number(r.cost_per_join) })));
    setLoading(false);
  }
  useEffect(()=>{ load(); },[]);

  async function toggle(b:string){
    if(open===b){ setOpen(null); setJoiners(null); return; }
    setOpen(b); setJoiners(null);
    const { data, error }=await supabase.rpc('admin_wa_batch_joiners',{ p_batch:b });
    if(error) alert(error.message);
    setJoiners(data||[]);
  }

  function readFile(f:File){
    const name=f.name.match(/batch[-_ ]?(\d+)/i);
    const date=f.name.match(/(\d{4}-\d{2}-\d{2})/);
    f.text().then(t=>{
      const list=Array.from(new Set((t.match(/\d{10,12}/g)||[]).map(n=>n.slice(-10)).filter(n=>/^[6-9]\d{9}$/.test(n))));
      setPhones(list);
      setForm(v=>({ ...v,
        batch: v.batch || (name?`Batch ${name[1]}`:''),
        sentAt: v.sentAt || (date?`${date[1]}T20:00`:''),
      }));
    });
  }

  async function save(){
    if(!form.batch.trim()||!form.sentAt||phones.length===0){ alert('Pick the sent list file, a batch name and the send time.'); return; }
    setBusy(true);
    const { data, error }=await supabase.rpc('admin_wa_add_batch',{
      p_batch:form.batch.trim(), p_template:form.template, p_sent_at:new Date(form.sentAt).toISOString(),
      p_cost:form.cost?Number(form.cost):null, p_phones:phones,
    });
    setBusy(false);
    if(error){ alert('Could not save: '+error.message); return; }
    alert(`Saved ${data} numbers to ${form.batch.trim()}.`);
    setAdding(false); setPhones([]); setForm({ batch:'', template:'rc_app_download_te', sentAt:'', cost:'0.863' });
    if(fileRef.current) fileRef.current.value='';
    load();
  }

  const tot=rows.reduce((a,r)=>({ sent:a.sent+r.sent, joined:a.joined+r.joined, cost:a.cost+(r.cost||0) }),{ sent:0, joined:0, cost:0 });

  return (
    <>
      <h1 className="h1">WhatsApp batches</h1>
      <p className="sub">Each invite batch you sent, and how many of those people made a Rooster Club account after the message.</p>

      <div className="card">
        <div className="card-h">
          <h2>All batches — {tot.joined} joined from {tot.sent} sent{tot.sent?` (${(tot.joined/tot.sent*100).toFixed(1)}%)`:''}{tot.cost?` · ${inr(Math.round(tot.cost))} spent`:''}</h2>
          <div style={{display:'flex',gap:8}}>
            <button className="btn" onClick={load}><RefreshCw size={14}/> Refresh</button>
            <button className="btn" onClick={()=>setAdding(v=>!v)}><Upload size={14}/> Add sent list</button>
          </div>
        </div>

        {adding && (
          <div style={{padding:12,borderBottom:'1px solid #eee',display:'grid',gap:8,maxWidth:520}}>
            <label>Sent list file (the CSV from the whatsapp folder)
              <input ref={fileRef} type="file" accept=".csv,.txt" onChange={e=>e.target.files?.[0]&&readFile(e.target.files[0])}/>
            </label>
            {phones.length>0 && <div className="muted">{phones.length} numbers found in the file.</div>}
            <label>Batch name <input value={form.batch} onChange={e=>setForm({...form,batch:e.target.value})} placeholder="Batch 2"/></label>
            <label>Message template <input value={form.template} onChange={e=>setForm({...form,template:e.target.value})}/></label>
            <label>Sent at <input type="datetime-local" value={form.sentAt} onChange={e=>setForm({...form,sentAt:e.target.value})}/></label>
            <label>Cost per message (₹) <input value={form.cost} onChange={e=>setForm({...form,cost:e.target.value})}/></label>
            <div><button className="btn" disabled={busy} onClick={save}>{busy?'Saving…':'Save batch'}</button></div>
          </div>
        )}

        {loading?<Loading/>:rows.length===0?<Empty text="No batches yet. Use “Add sent list” to upload one."/>:(
          <table>
            <thead><tr><th>Batch</th><th>Sent</th><th>People</th><th>Joined</th><th>In 24 h</th><th>Join rate</th><th>Cost</th><th>Cost per join</th></tr></thead>
            <tbody>
              {rows.map(r=>{
                const pct=r.sent?r.joined/r.sent*100:0;
                return (<Fragment key={r.batch}>
                  <tr style={{cursor:'pointer'}} onClick={()=>toggle(r.batch)}>
                    <td><b>{r.batch}</b><div className="muted">{r.template||''}</div></td>
                    <td>{fmt(r.sent_at)}</td>
                    <td>{r.sent}</td>
                    <td><b>{r.joined}</b></td>
                    <td>{r.joined_24h}</td>
                    <td>{pct.toFixed(1)}%</td>
                    <td>{r.cost?inr(r.cost):'—'}</td>
                    <td>{r.cost_per_join?inr(r.cost_per_join):'—'}</td>
                  </tr>
                  {open===r.batch && (
                    <tr><td colSpan={8}>
                      {joiners==null?<Loading/>:joiners.length===0?<Empty text="Nobody from this batch has joined yet."/>:(
                        <table>
                          <thead><tr><th>Member</th><th>Place</th><th>Joined</th><th>Hours after message</th></tr></thead>
                          <tbody>{joiners.map(j=>(
                            <tr key={j.user_id}>
                              <td><UserLink id={j.user_id}>@{j.handle||'—'}</UserLink></td>
                              <td>{[j.district,j.state].filter(Boolean).join(', ')||'—'}</td>
                              <td>{fmt(j.joined_at)}</td>
                              <td>{j.hours_after}</td>
                            </tr>))}
                          </tbody>
                        </table>
                      )}
                    </td></tr>
                  )}
                </Fragment>);
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
