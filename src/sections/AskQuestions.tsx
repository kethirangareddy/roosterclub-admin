import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { Bot, RefreshCw, ThumbsUp, ThumbsDown, Camera, HelpCircle, Ban } from 'lucide-react';
import { Empty, Loading, timeAgo, useParamState, UserLink } from '../ui';

// "Ask Rooster Club" questions (27 Oct 2026). What people asked the AI helper and how it
// answered — 👎 and "not sure" answers show which Rooster School lessons are missing.
// Reads admin_ask_stats + admin_ask_log (both admin-only RPCs).
type Filter = 'all'|'down'|'unsure'|'photo'|'offtopic'|'up';
const FILTERS: { key:Filter; label:string }[] = [
  { key:'all', label:'All' },
  { key:'down', label:'👎 Not helpful' },
  { key:'unsure', label:'Not sure' },
  { key:'photo', label:'Photos' },
  { key:'offtopic', label:'Off-topic' },
  { key:'up', label:'👍 Helpful' },
];
const LANGS: Record<string,string> = { en:'English', te:'Telugu', hi:'Hindi', kn:'Kannada', ta:'Tamil', ml:'Malayalam' };

export default function AskQuestions(){
  const [filter,setFilter]=useParamState<Filter>('ask','all');
  const [days,setDays]=useState(30);
  const [rows,setRows]=useState<any[]>([]);
  const [stats,setStats]=useState<any>(null);
  const [loading,setLoading]=useState(true);
  const [open,setOpen]=useState<Set<number>>(new Set());

  async function load(){
    setLoading(true);
    const [s,l]=await Promise.all([
      supabase.rpc('admin_ask_stats',{ p_days:days }),
      supabase.rpc('admin_ask_log',{ p_days:days, p_filter:filter, p_limit:300 }),
    ]);
    if(s.error||l.error) alert((s.error||l.error)!.message);
    setStats(s.data||null); setRows(l.data||[]); setLoading(false);
  }
  useEffect(()=>{ load(); },[filter,days]);

  function toggle(id:number){ setOpen(o=>{ const n=new Set(o); n.has(id)?n.delete(id):n.add(id); return n; }); }
  const nameOf=(r:any)=>r.full_name||(r.handle?'@'+r.handle:'User');
  const st=stats||{};
  const rated=Number(st.up||0)+Number(st.down||0);

  return (
    <>
      <h1 className="h1">Ask questions</h1>
      <p className="sub">What people asked “Ask Rooster Club” and what the AI answered. 👎 and “not sure” answers show which lessons to write next.</p>

      <div className="kpis">
        <div className="kpi grad-blue"><div className="lab"><Bot size={14}/> Questions</div><div className="val">{st.total??'—'}</div>
          <div className="delta">{st.users??0} people · last {days} days</div></div>
        <div className="kpi grad-green"><div className="lab"><ThumbsUp size={14}/> Helpful</div><div className="val">{st.up??'—'}</div>
          <div className="delta">{rated?Math.round(100*Number(st.up||0)/rated)+'% of rated':'no ratings yet'}</div></div>
        <div className="kpi"><div className="lab"><ThumbsDown size={14}/> Not helpful</div><div className="val">{st.down??'—'}</div>
          <div className="delta">{st.unsure??0} “not sure” answers</div></div>
        <div className="kpi"><div className="lab"><Camera size={14}/> Photos</div><div className="val">{st.photos??'—'}</div>
          <div className="delta">{st.off_topic??0} off-topic · {st.cached??0} reused answers</div></div>
      </div>

      <div className="card">
        <div className="card-h">
          <div className="tabbar" style={{margin:0}}>
            {FILTERS.map(f=>(
              <button key={f.key} className={filter===f.key?'active':''} onClick={()=>setFilter(f.key)}>{f.label}</button>
            ))}
          </div>
          <div className="row-acts">
            <select value={days} onChange={e=>setDays(Number(e.target.value))} title="Time range">
              <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
            </select>
            <button className="btn ghost sm" onClick={load} title="Refresh"><RefreshCw size={13}/></button>
          </div>
        </div>
        {loading?<Loading/>:rows.length===0?<Empty text="No questions here yet."/>:(
          <table>
            <thead><tr><th>When</th><th>Who</th><th>Question</th><th>Answer</th><th>Rating</th></tr></thead>
            <tbody>
              {rows.map(r=>(
                <tr key={r.id}>
                  <td className="muted" style={{whiteSpace:'nowrap'}} title={new Date(r.created_at).toLocaleString()}>{timeAgo(r.created_at)}</td>
                  <td style={{whiteSpace:'nowrap'}}>
                    {r.user_id?<UserLink id={r.user_id}>{nameOf(r)}</UserLink>:<span className="muted">deleted</span>}
                    {r.pro && <div><span className="badge b-ok" style={{fontSize:10.5}}>Breeder Pro</span></div>}
                  </td>
                  <td style={{maxWidth:280}}>
                    <div style={{whiteSpace:'pre-wrap'}}>{r.question}</div>
                    <div style={{display:'flex',gap:4,flexWrap:'wrap',marginTop:4}}>
                      {r.lang && <span className="badge b-mut" style={{fontSize:10.5}}>{LANGS[r.lang]??r.lang}</span>}
                      {r.has_photo && <span className="badge b-mut" style={{fontSize:10.5}}><Camera size={10}/> photo</span>}
                      {r.off_topic && <span className="badge b-warn" style={{fontSize:10.5}}><Ban size={10}/> off-topic</span>}
                      {r.unsure && <span className="badge b-warn" style={{fontSize:10.5}}><HelpCircle size={10}/> not sure</span>}
                      {r.cached && <span className="badge b-mut" style={{fontSize:10.5}}>reused</span>}
                    </div>
                  </td>
                  <td style={{maxWidth:420,cursor:'pointer'}} onClick={()=>toggle(r.id)} title="Click to show all / less">
                    <div style={{whiteSpace:'pre-wrap',fontSize:13,...(open.has(r.id)?{}:{display:'-webkit-box',WebkitLineClamp:3,WebkitBoxOrient:'vertical' as const,overflow:'hidden'})}}>
                      {r.answer}
                    </div>
                  </td>
                  <td style={{textAlign:'center'}}>
                    {r.rating===1?<ThumbsUp size={16} color="var(--ok)"/>:r.rating===-1?<ThumbsDown size={16} color="#C62828"/>:<span className="muted">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
