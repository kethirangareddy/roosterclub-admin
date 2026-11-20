// Command Center → Urbancrew (16 Nov 2026). Printed tees are made by Urbancrew (Tirupur).
// Four tabs:
//   Today     — today's rows exactly as the sheet gets them (A–P + Order No / Customer),
//               TOTAL / GST / OVERALL, "Send now", WhatsApp status, amount to pay, Mark paid.
//   History   — past days: sheet tab, labels PDF, amount, paid / unpaid.
//   Designs   — each design: selling price per T-shirt type, allowed colours, mockups per
//               type + colour, and the hidden print fields (H–M). Cost and margin are worked
//               out from the Rates tab.
//   Rates     — Urbancrew blank + print prices, GST, and the sheet / WhatsApp settings.
// The app never pays Urbancrew: Ranga pays by UPI himself, then taps "Mark paid".
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabase';
import { Empty, Field, Loading, Modal, inr } from '../ui';

type Tab = 'today' | 'history' | 'designs' | 'rates';
type Rate = { key: string; kind: 'blank' | 'print' | 'tax'; label: string; price: number; sort: number };
type TeeType = { key: string; label: string; product_name: string; gsm: string; colours: { key: string; name: string; hex: string; light?: boolean }[]; sort: number; front_sizes?: string[] };
/** Urbancrew catalogue: hoodie fronts are Chest or A4 only, sweatshirts have no pocket print. */
const canPrint = (t: TeeType, pf: Partial<PrintFiles>) => !effSize(pf) || !t.front_sizes?.length || t.front_sizes.includes(effSize(pf));
type PrintFiles = {
  product_id?: string; front_file: string; front_size: '' | 'pocket' | 'chest' | 'a4' | 'a3'; front_w_cm: string; front_h_cm: string;
  light_front_file: string; back_file: string; front_mockup: string; back_mockup: string; neck_label: string;
};
const SIZES = ['S', 'M', 'L', 'XL'];
const SIZE_LABEL: Record<string, string> = { pocket: 'Pocket', chest: 'Chest', a4: 'A4', a3: 'A3' };
const money = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
/** What to pay: Urbancrew's own amount once they tell us, else our estimate. */
const payable = (b: any) => Number(b.urbancrew_amount ?? b.overall ?? 0);
const istToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

/** A4 is 21.0 × 29.7 cm; a front wider or taller than that is charged as A3. */
function effSize(pf: Partial<PrintFiles>): string {
  const s = pf.front_size || '';
  if (s === 'a4' && (Number(pf.front_w_cm || 0) > 21 || Number(pf.front_h_cm || 0) > 29.7)) return 'a3';
  return s;
}
function rateOf(rates: Rate[], key: string) { return Number(rates.find((r) => r.key === key)?.price ?? 0); }
/** What Urbancrew charges for one piece of this design in this type, GST included. */
function unitCost(rates: Rate[], typeKey: string, pf: Partial<PrintFiles>) {
  const blank = rateOf(rates, 'blank:' + typeKey);
  const front = effSize(pf) ? rateOf(rates, 'print:' + effSize(pf)) : 0;
  const back = pf.back_file?.trim() ? rateOf(rates, 'print:a3') : 0;
  const label = pf.neck_label?.trim() ? rateOf(rates, 'print:neck_label') : 0;
  const gst = rateOf(rates, 'tax:gst');
  const before = blank + front + back + label;
  return { blank, print: front + back + label, before, withGst: Math.round(before * (1 + gst / 100) * 100) / 100 };
}

export default function Urbancrew() {
  const [tab, setTab] = useState<Tab>('today');
  return (
    <div>
      <div className="card-h" style={{ border: 0, padding: '0 0 12px' }}><h2>Urbancrew · printed T-shirts</h2></div>
      <div className="tabbar">
        {([['today', 'Urbancrew today'], ['history', 'History'], ['designs', 'Apparel products'], ['rates', 'Rates & settings']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'today' && <Today />}
      {tab === 'history' && <History />}
      {tab === 'designs' && <Designs />}
      {tab === 'rates' && <Rates />}
    </div>
  );
}

// ---------------------------------------------------------------- Today
function SheetTable({ b, labelsUrl }: { b: any; labelsUrl?: string | null }) {
  const rows: any[] = b?.rows ?? [];
  if (!rows.length) return <Empty text="No paid T-shirt orders waiting." />;
  const L = (u: string) => (u ? <a href={u} target="_blank" rel="noreferrer">link</a> : <span className="muted">—</span>);
  return (
    <div style={{ overflowX: 'auto' }}>
      <table>
        <thead><tr>
          {/* A–P exactly as UC_POD_FORMAT. The last two columns are only here, to help you match orders; they are not written to the sheet. */}
          {['S.No', 'Product Name', 'GSM', 'Color', 'Size', 'QTY', 'Front Print Size', 'Front Design file Drive Link', 'Back Design file Drive Link', 'Front Mockup', 'Back Mockup', 'Plain Price', 'Neck Label', 'Print Price', 'Total', 'Shipping Labels ( All in One PDF)'].map((h) => <th key={h}>{h}</th>)}
          <th className="muted">Order No (not in sheet)</th><th className="muted">Customer (not in sheet)</th>
        </tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.sno} style={r.missing ? { background: '#FDECEA' } : undefined} title={r.missing ? 'Missing front print file or size — this order is held back' : r.design}>
              <td>{r.sno}</td><td>{r.product_name}</td><td>{r.gsm}</td><td>{r.color}</td><td>{r.size}</td><td>{r.qty}</td>
              <td>{r.front_size || <b style={{ color: '#a52f22' }}>missing</b>}</td>
              <td>{L(r.front_link)}</td><td>{L(r.back_link)}</td><td>{L(r.front_mockup)}</td><td>{L(r.back_mockup)}</td>
              <td className="right">{money(r.plain)}</td><td>{L(r.neck_label)}</td><td className="right">{money(r.print_price)}</td>
              <td className="right"><b>{money(r.total)}</b></td>
              <td>{i === 0 ? (labelsUrl ? L(labelsUrl) : <span className="muted">made on send</span>) : ''}</td>
              <td>{r.order_no}</td><td>{r.customer}</td>
            </tr>
          ))}
          <tr><td colSpan={13} /><td><b>TOTAL</b></td><td className="right"><b>{money(b.total)}</b></td><td colSpan={3} /></tr>
          <tr><td colSpan={13} /><td><b>GST {Number(b.gst_pct ?? 5)}%</b></td><td className="right"><b>{money(b.gst)}</b></td><td colSpan={3} /></tr>
          <tr><td colSpan={13} /><td><b>OVERALL</b></td><td className="right"><b>{money(b.overall)}</b></td><td colSpan={3} /></tr>
        </tbody>
      </table>
    </div>
  );
}

function BatchActions({ b, onDone }: { b: any; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  async function setAmount(): Promise<boolean> {
    const v = prompt(`Amount Urbancrew told you for ${b.tab_name ?? 'this day'} (our estimate ${money(b.overall)}):`, String(b.urbancrew_amount ?? b.overall ?? ''));
    if (v === null) return false;
    const n = Number(String(v).replace(/[^0-9.]/g, ''));
    if (!(n >= 0) || String(v).trim() === '') { alert('Type the amount in rupees.'); return false; }
    setBusy(true);
    const { error } = await supabase.rpc('urbancrew_set_amount', { p_batch: b.id, p_amount: n });
    setBusy(false);
    if (error) { alert(error.message); return false; }
    b.urbancrew_amount = n;
    return true;
  }
  async function markPaid(undo = false) {
    if (!undo && b.urbancrew_amount == null && !(await setAmount())) return;
    const ref = undo ? null : prompt(`Paid Urbancrew ${money(payable(b))} by UPI yourself?\nUPI reference (optional):`, '');
    if (!undo && ref === null) return;
    setBusy(true);
    const { error } = await supabase.rpc('urbancrew_mark_paid', { p_batch: b.id, p_ref: ref || null, p_undo: undo });
    setBusy(false);
    if (error) alert(error.message); else onDone();
  }
  async function retry() {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('urbancrew-daily', { body: { retry_batch: b.id } });
    setBusy(false);
    if (error || data?.error) alert('Retry failed: ' + (data?.error ?? error?.message) + (data?.missing ? '\n• ' + data.missing.join('\n• ') : ''));
    onDone();
  }
  return (
    <div className="row-acts">
      {b.status === 'sent' && !b.paid_at && <button className="btn ghost sm" disabled={busy} onClick={async () => { if (await setAmount()) onDone(); }}>{b.urbancrew_amount == null ? "Enter Urbancrew's amount" : 'Change amount'}</button>}
      {b.status === 'sent' && !b.paid_at && <button className="btn ok sm" disabled={busy} onClick={() => markPaid()}>Mark paid</button>}
      {b.paid_at && <button className="btn ghost sm" disabled={busy} onClick={() => markPaid(true)}>Undo paid</button>}
      {(b.status === 'failed' || (b.status === 'sent' && b.wa_status !== 'sent')) && b.order_ids?.length > 0 &&
        <button className="btn ghost sm" disabled={busy} onClick={retry}>Retry sheet & WhatsApp</button>}
    </div>
  );
}

function Today() {
  const [prev, setPrev] = useState<any>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [unpaid, setUnpaid] = useState(0);
  const [auto, setAuto] = useState<boolean | null>(null);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const [p, b, u, s] = await Promise.all([
      supabase.rpc('urbancrew_preview'),
      supabase.from('urbancrew_batches').select('*').eq('batch_date', istToday()).order('created_at', { ascending: false }),
      supabase.from('urbancrew_batches').select('overall, urbancrew_amount').eq('status', 'sent').is('paid_at', null),
      supabase.from('urbancrew_settings').select('auto_send').eq('id', 1).maybeSingle(),
    ]);
    if (p.error) alert('Preview failed: ' + p.error.message);
    setPrev(p.data ?? null);
    setBatches(b.data ?? []);
    setUnpaid((u.data ?? []).reduce((n: number, r: any) => n + payable(r), 0));
    setAuto(s.data?.auto_send ?? null);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function sendNow() {
    if (!prev?.rows?.length) return;
    if (!confirm(`Send ${prev.items} items (${money(prev.overall)}) to Urbancrew now?\nThis books Shiprocket, writes today's sheet tab and sends the WhatsApp.`)) return;
    setSending(true);
    const { data, error } = await supabase.functions.invoke('urbancrew-daily', { body: {} });
    setSending(false);
    if (error || data?.error) {
      let msg = data?.error ?? error?.message ?? 'failed';
      try { const ctx = await (error as any)?.context?.json?.(); if (ctx?.error) msg = ctx.error + (ctx.missing ? '\n• ' + ctx.missing.join('\n• ') : ''); } catch { /* no body */ }
      if (data?.missing) msg += '\n• ' + data.missing.join('\n• ');
      alert(msg);
    } else if (data?.nothing) alert(data.message);
    else alert(`Sent: ${data.items} items, ${money(data.overall)}. WhatsApp ${data.wa_status}.`);
    load();
  }

  if (loading) return <Loading />;
  const missing = (prev?.rows ?? []).filter((r: any) => r.missing).length;
  return (
    <>
      <div className="card" style={{ padding: 16, display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
        <div><div className="muted" style={{ fontSize: 12 }}>Waiting to send</div><div style={{ fontSize: 22, fontWeight: 700 }}>{prev?.items ?? 0} items · {prev?.order_count ?? 0} orders</div></div>
        <div><div className="muted" style={{ fontSize: 12 }}>Our estimate (with GST) — Urbancrew confirms</div><div style={{ fontSize: 22, fontWeight: 700 }}>{money(prev?.overall ?? 0)}</div></div>
        <div><div className="muted" style={{ fontSize: 12 }}>Pay Urbancrew (sent, not yet paid)</div><div style={{ fontSize: 22, fontWeight: 700, color: unpaid > 0 ? '#8a4600' : undefined }}>{money(unpaid)}</div></div>
        <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
          <button className="btn" disabled={sending || !prev?.rows?.length} onClick={sendNow}>{sending ? 'Sending…' : 'Send now'}</button>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{auto ? 'Otherwise sent automatically at 6 PM' : 'Auto-send at 6 PM is OFF (Rates & settings)'}</div>
        </div>
      </div>
      {missing > 0 && <div className="card" style={{ padding: 12, background: '#FDECEA', color: '#a52f22' }}>{missing} row(s) have no front print file or size. Those orders are held back until you fill them in Apparel products.</div>}
      <div className="card"><div className="card-h"><h2>Today's rows — exactly as the sheet will get them</h2></div><SheetTable b={prev} /></div>

      {batches.map((b) => (
        <div key={b.id} className="card">
          <div className="card-h">
            <h2>Sent {new Date(b.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {b.tab_name ?? '—'} · {b.trigger === 'auto' ? 'auto' : 'by you'}</h2>
            <BatchActions b={b} onDone={load} />
          </div>
          <div style={{ padding: '10px 18px', display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13 }}>
            <span>Status: <span className={'badge ' + (b.status === 'sent' ? 'b-ok' : b.status === 'failed' ? 'b-danger' : 'b-warn')}>{b.status}</span></span>
            <span>WhatsApp: <span className={'badge ' + (b.wa_status === 'sent' ? 'b-ok' : 'b-warn')}>{b.wa_status ?? '—'}</span>{b.wa_error ? <span className="muted"> {String(b.wa_error).slice(0, 120)}</span> : null}</span>
            <span>Amount to pay: <b>{money(payable(b))}</b> {b.urbancrew_amount == null ? <span className="muted">(our estimate — enter Urbancrew's amount)</span> : Number(b.urbancrew_amount) !== Number(b.overall) ? <span className="muted">(our estimate was {money(b.overall)})</span> : null} {b.paid_at ? <span className="badge b-ok">paid {b.paid_ref ? '· ' + b.paid_ref : ''}</span> : <span className="badge b-warn">unpaid</span>}</span>
            {b.sheet_url && <a href={b.sheet_url} target="_blank" rel="noreferrer">Open sheet tab</a>}
            {b.labels_pdf_url && <a href={b.labels_pdf_url} target="_blank" rel="noreferrer">Labels PDF</a>}
          </div>
          {(b.log ?? []).filter((l: any) => l.ok === false).map((l: any, i: number) => (
            <div key={i} style={{ padding: '4px 18px', color: '#a52f22', fontSize: 12 }}>{l.step}{l.order ? ' ' + l.order : ''}: {l.error}</div>
          ))}
          <SheetTable b={{ rows: b.rows, total: b.subtotal, gst: b.gst, overall: b.overall, gst_pct: 5 }} labelsUrl={b.labels_pdf_url} />
        </div>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- History
function History() {
  const [rows, setRows] = useState<any[] | null>(null);
  async function load() {
    const { data, error } = await supabase.from('urbancrew_batches')
      .select('id, batch_date, created_at, tab_name, sheet_url, labels_pdf_url, item_count, overall, urbancrew_amount, status, wa_status, paid_at, paid_ref, order_ids, trigger')
      .order('created_at', { ascending: false }).limit(200);
    if (error) alert(error.message);
    setRows(data ?? []);
  }
  useEffect(() => { load(); }, []);
  if (!rows) return <Loading />;
  if (!rows.length) return <Empty text="Nothing sent to Urbancrew yet." />;
  const unpaid = rows.filter((r) => r.status === 'sent' && !r.paid_at).reduce((n, r) => n + payable(r), 0);
  return (
    <div className="card">
      <div className="card-h"><h2>Past days</h2><span>Unpaid total: <b>{money(unpaid)}</b></span></div>
      <table>
        <thead><tr><th>Day</th><th>Sheet tab</th><th>Labels</th><th className="right">Items</th><th className="right">Our estimate</th><th className="right">Urbancrew's amount</th><th>WhatsApp</th><th>Paid</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.batch_date}<div className="muted" style={{ fontSize: 11 }}>{r.trigger === 'auto' ? 'auto 6 PM' : 'Send now'} · {r.status}</div></td>
              <td>{r.sheet_url ? <a href={r.sheet_url} target="_blank" rel="noreferrer">{r.tab_name}</a> : <span className="muted">—</span>}</td>
              <td>{r.labels_pdf_url ? <a href={r.labels_pdf_url} target="_blank" rel="noreferrer">PDF</a> : <span className="muted">—</span>}</td>
              <td className="right">{r.item_count}</td>
              <td className="right">{money(r.overall)}</td>
              <td className="right">{r.urbancrew_amount == null ? <span className="muted">not entered</span> : <b>{money(r.urbancrew_amount)}</b>}</td>
              <td><span className={'badge ' + (r.wa_status === 'sent' ? 'b-ok' : 'b-warn')}>{r.wa_status ?? '—'}</span></td>
              <td>{r.paid_at ? <span className="badge b-ok">paid {new Date(r.paid_at).toLocaleDateString('en-IN')}{r.paid_ref ? ' · ' + r.paid_ref : ''}</span> : r.status === 'sent' ? <span className="badge b-warn">unpaid</span> : <span className="muted">—</span>}</td>
              <td><BatchActions b={r} onDone={load} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- Designs
const emptyPf = (): PrintFiles => ({ front_file: '', front_size: '', front_w_cm: '', front_h_cm: '', light_front_file: '', back_file: '', front_mockup: '', back_mockup: '', neck_label: '' });

function Designs() {
  const [products, setProducts] = useState<any[] | null>(null);
  const [files, setFiles] = useState<Record<string, PrintFiles>>({});
  const [types, setTypes] = useState<TeeType[]>([]);
  const [rates, setRates] = useState<Rate[]>([]);
  const [edit, setEdit] = useState<any | null>(null);

  async function load() {
    const [p, f, t, r] = await Promise.all([
      supabase.from('shop_products').select('*').eq('category', 'apparel').neq('status', 'removed').order('created_at'),
      supabase.from('apparel_print_files').select('*'),
      supabase.from('apparel_tee_types').select('*').order('sort'),
      supabase.from('apparel_rates').select('*').order('sort'),
    ]);
    if (p.error) alert(p.error.message);
    setProducts(p.data ?? []);
    setFiles(Object.fromEntries((f.data ?? []).map((x: any) => [x.product_id, x])));
    setTypes((t.data ?? []) as TeeType[]);
    setRates((r.data ?? []) as Rate[]);
  }
  useEffect(() => { load(); }, []);

  if (!products) return <Loading />;
  return (
    <>
      <div className="card">
        <div className="card-h"><h2>Designs ({products.length})</h2><button className="btn sm" onClick={() => setEdit({ isNew: true })}>+ New design</button></div>
        <table>
          <thead><tr><th>Design</th><th>Print</th>{types.map((t) => <th key={t.key} className="right">{t.label}</th>)}<th>Status</th><th /></tr></thead>
          <tbody>
            {products.map((p) => {
              const pf = files[p.id] ?? {};
              const sold = new Map(((p.apparel?.types ?? []) as any[]).map((x) => [x.key, x]));
              const ok = !!(pf as any).front_file && !!effSize(pf);
              return (
                <tr key={p.id}>
                  <td><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{p.image_url && <img src={p.image_url} className="thumb" style={{ width: 36, height: 45, objectFit: 'cover' }} />}<b>{p.name}</b></div></td>
                  <td>{ok ? <>{SIZE_LABEL[effSize(pf)]}{(pf as any).back_file ? ' + back A3' : ''}{(pf as any).neck_label ? ' + label' : ''}</> : <span className="badge b-danger">print file missing</span>}</td>
                  {types.map((t) => {
                    const s: any = sold.get(t.key);
                    if (!s) return <td key={t.key} className="right muted">—</td>;
                    const c = unitCost(rates, t.key, pf);
                    const m = s.price - c.withGst;
                    return <td key={t.key} className="right">{inr(s.price)}<div className="muted" style={{ fontSize: 11 }}>cost {money(c.withGst)} · <span style={{ color: m < 0 ? '#a52f22' : '#1f6b26' }}>margin {money(m)}</span></div></td>;
                  })}
                  <td><span className={'badge ' + (p.status === 'active' ? 'b-ok' : 'b-mut')}>{p.status}</span></td>
                  <td><button className="btn ghost sm" onClick={() => setEdit(p)}>Edit</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="muted" style={{ fontSize: 12, padding: '10px 18px' }}>Cost = Urbancrew blank + prints (back is always A3, neck label ₹5) + GST, from Rates & settings. Margin is before Shiprocket shipping.</div>
      </div>
      {edit && <DesignEditor product={edit.isNew ? null : edit} pf={edit.isNew ? emptyPf() : { ...emptyPf(), ...(files[edit.id] ?? {}) }} types={types} rates={rates}
        onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </>
  );
}

async function uploadImages(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files.filter((f) => f.type.startsWith('image/'))) {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `admin/apparel-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const up = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: true });
    if (up.error) { alert('Image upload failed: ' + up.error.message); break; }
    urls.push(supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl);
  }
  return urls;
}

type TypeRow = { on: boolean; price: string; colours: string[] };

function DesignEditor({ product, pf: pf0, types, rates, onClose, onSaved }: {
  product: any | null; pf: PrintFiles; types: TeeType[]; rates: Rate[]; onClose: () => void; onSaved: () => void;
}) {
  const [name, setName] = useState(product?.name ?? '');
  const [nameTe, setNameTe] = useState(product?.name_te ?? '');
  const [desc, setDesc] = useState(product?.description ?? '');
  const [status, setStatus] = useState(product?.status ?? 'draft');
  const [images, setImages] = useState<string[]>(product?.images?.length ? product.images : product?.image_url ? [product.image_url] : []);
  const [pf, setPf] = useState<PrintFiles>(pf0);
  const [mockups, setMockups] = useState<Record<string, Record<string, string[]>>>(product?.apparel?.mockups ?? {});
  const [rows, setRows] = useState<Record<string, TypeRow>>(() => {
    const sold = new Map(((product?.apparel?.types ?? []) as any[]).map((x) => [x.key, x]));
    return Object.fromEntries(types.map((t) => {
      const s: any = sold.get(t.key);
      return [t.key, { on: !!s, price: s ? String(s.price) : '', colours: s?.colours?.length ? s.colours : t.colours.map((c) => c.key) }];
    }));
  });
  const [mType, setMType] = useState<string>(types[0]?.key ?? '');
  const [mColour, setMColour] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const setP = (patch: Partial<PrintFiles>) => setPf({ ...pf, ...patch });
  const setRow = (k: string, patch: Partial<TypeRow>) => setRows({ ...rows, [k]: { ...rows[k], ...patch } });
  const mt = types.find((t) => t.key === mType);
  const mColours = (mt?.colours ?? []).filter((c) => rows[mType]?.colours.includes(c.key));
  useEffect(() => { if (!mColours.some((c) => c.key === mColour)) setMColour(mColours[0]?.key ?? ''); }, [mType, rows]);

  const a3Note = pf.front_size === 'a4' && effSize(pf) === 'a3';

  async function save() {
    if (!name.trim()) { alert('Name is required.'); return; }
    const sold = types.filter((t) => rows[t.key]?.on);
    if (!sold.length) { alert('Turn on at least one T-shirt type.'); return; }
    for (const t of sold) {
      if (!canPrint(t, pf)) { alert(`${t.label} can't take a ${SIZE_LABEL[effSize(pf)]} front print (Urbancrew allows ${(t.front_sizes ?? []).map((x) => SIZE_LABEL[x]).join(', ')}). Turn it off or change the front size.`); return; }
      if (!(Number(rows[t.key].price) > 0)) { alert(`Set a selling price for ${t.label}.`); return; }
      if (!rows[t.key].colours.length) { alert(`Pick at least one colour for ${t.label}.`); return; }
    }
    if (status === 'active' && (!pf.front_file.trim() || !pf.front_size)) {
      if (!confirm('No front print file / size yet. Orders for this design will be held back from Urbancrew until you add it. Save anyway?')) return;
    }
    setBusy(true);
    const typesJson = sold.map((t) => ({ key: t.key, price: Number(rows[t.key].price), colours: rows[t.key].colours }));
    const minPrice = Math.min(...typesJson.map((t) => t.price));
    const apparel = { ...(product?.apparel ?? { fit: 'oversized', colours: [], fabric: '100% combed cotton', made_in: 'India' }), types: typesJson, mockups };
    const payload: any = {
      name: name.trim(), name_te: nameTe.trim() || null, description: desc.trim() || null, status,
      category: 'apparel', price: minPrice, mrp: null, prepaid: true, delivery_included: product?.delivery_included ?? true,
      ships_from: 'maker', maker_name: 'Rooster Club Apparel', stock_count: 999,
      images, image_url: images[0] ?? null, apparel,
    };
    let id = product?.id; let error: any;
    if (id) ({ error } = await supabase.from('shop_products').update(payload).eq('id', id));
    else {
      const { data: { user } } = await supabase.auth.getUser();
      const r = await supabase.from('shop_products').insert({ ...payload, user_id: user?.id }).select('id').single();
      error = r.error; id = r.data?.id;
    }
    if (!error) {
      const clean = (s: string) => s.trim() || null;
      ({ error } = await supabase.from('apparel_print_files').upsert({
        product_id: id, front_file: clean(pf.front_file), front_size: pf.front_size || null,
        front_w_cm: pf.front_w_cm === '' ? null : Number(pf.front_w_cm), front_h_cm: pf.front_h_cm === '' ? null : Number(pf.front_h_cm),
        light_front_file: clean(pf.light_front_file), back_file: clean(pf.back_file), front_mockup: clean(pf.front_mockup),
        back_mockup: clean(pf.back_mockup), neck_label: clean(pf.neck_label), updated_at: new Date().toISOString(),
      }, { onConflict: 'product_id' }));
    }
    if (!error) {
      // One variant per type × colour × size (S–XL). Print on demand: stock 999. Never delete — orders point at them.
      const want = sold.flatMap((t, ti) => rows[t.key].colours.flatMap((c) => SIZES.map((s, si) => ({
        product_id: id, tee_type: t.key, colour: c, size: s, stock_count: 999, active: true, sort: (t.sort || ti + 1) * 100 + si + 1,
      }))));
      ({ error } = await supabase.from('shop_product_variants').upsert(want, { onConflict: 'product_id,tee_type,colour,size' }));
      if (!error) {
        const keep = new Set(want.map((v) => `${v.tee_type}|${v.colour}|${v.size}`));
        const { data: existing } = await supabase.from('shop_product_variants').select('id, tee_type, colour, size, active').eq('product_id', id);
        const off = (existing ?? []).filter((v: any) => v.active && !keep.has(`${v.tee_type}|${v.colour}|${v.size}`)).map((v: any) => v.id);
        if (off.length) ({ error } = await supabase.from('shop_product_variants').update({ active: false }).in('id', off));
      }
    }
    setBusy(false);
    if (error) { alert('Could not save: ' + error.message); return; }
    onSaved();
  }

  const thumbs = (list: string[], set: (l: string[]) => void) => (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
      {list.map((u, k) => (
        <div key={u} style={{ textAlign: 'center' }}>
          <img src={u} className="thumb" style={{ width: 48, height: 60, objectFit: 'cover', outline: k === 0 ? '2px solid #BA7517' : 'none' }} />
          <div style={{ display: 'flex', gap: 2 }}>
            {k !== 0 && <button className="btn ghost sm" onClick={() => set([u, ...list.filter((x) => x !== u)])}>1st</button>}
            <button className="btn ghost sm" onClick={() => set(list.filter((x) => x !== u))}>✕</button>
          </div>
        </div>
      ))}
    </div>
  );
  const mList = mockups[mType]?.[mColour] ?? [];
  const setMList = (l: string[]) => setMockups({ ...mockups, [mType]: { ...(mockups[mType] ?? {}), [mColour]: l } });

  return (
    <Modal title={product ? `Edit ${product.name}` : 'New design'} onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <div className="grid2">
        <Field label="Design name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Aseel Heritage" /></Field>
        <Field label="Name in Telugu"><input value={nameTe} onChange={(e) => setNameTe(e.target.value)} /></Field>
      </div>
      <div className="grid2">
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="active">active (on sale)</option><option value="draft">draft (only you see it)</option></select></Field>
        <Field label="Main photos (shown when a type + colour has no mockup)">
          <label className="btn ghost sm" style={{ cursor: 'pointer' }}>+ Photos
            <input type="file" accept="image/*" multiple hidden onChange={async (e) => { const u = await uploadImages(Array.from(e.target.files ?? [])); setImages([...images, ...u].slice(0, 8)); }} />
          </label>
        </Field>
      </div>
      {thumbs(images, setImages)}
      <Field label="Description"><textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>

      <div style={{ fontWeight: 700, margin: '14px 0 6px' }}>T-shirt types, selling price and colours</div>
      {types.map((t) => {
        const r = rows[t.key]; const c = unitCost(rates, t.key, pf); const m = Number(r.price || 0) - c.withGst;
        return (
          <div key={t.key} style={{ border: '1px solid #E3D9C9', borderRadius: 10, padding: 10, marginBottom: 8, background: r.on ? '#fff' : '#FAF7F1' }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 700, minWidth: 210 }}>
                <input type="checkbox" checked={r.on} disabled={!r.on && !canPrint(t, pf)} onChange={(e) => setRow(t.key, { on: e.target.checked })} /> {t.label} · {t.gsm} GSM
              </label>
              {!canPrint(t, pf) && <span className="badge b-warn">front print {SIZE_LABEL[effSize(pf)]} not possible on {t.label} (only {(t.front_sizes ?? []).map((x) => SIZE_LABEL[x]).join(' / ')})</span>}
              {r.on && <>
                <label>Sell at ₹ <input type="number" value={r.price} onChange={(e) => setRow(t.key, { price: e.target.value })} style={{ width: 90 }} /></label>
                <span className="muted" style={{ fontSize: 12 }}>Urbancrew cost {money(c.withGst)} ({money(c.blank)} blank + {money(c.print)} print + GST)</span>
                <b style={{ color: m < 0 ? '#a52f22' : '#1f6b26', fontSize: 13 }}>margin {money(m)}</b>
              </>}
            </div>
            {r.on && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {t.colours.map((col) => {
                  const on = r.colours.includes(col.key);
                  return (
                    <label key={col.key} style={{ display: 'flex', gap: 4, alignItems: 'center', border: '1px solid ' + (on ? '#7B3F00' : '#E3D9C9'), borderRadius: 8, padding: '3px 7px', fontSize: 12, cursor: 'pointer' }}>
                      <input type="checkbox" checked={on} onChange={() => setRow(t.key, { colours: on ? r.colours.filter((x) => x !== col.key) : [...r.colours, col.key] })} />
                      <span style={{ width: 12, height: 12, borderRadius: 6, background: col.hex, border: '1px solid #ccc', display: 'inline-block' }} /> {col.name}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      <div style={{ fontWeight: 700, margin: '14px 0 6px' }}>Mockups per type and colour</div>
      <div className="muted" style={{ fontSize: 12 }}>The app shows these when the buyer taps that type and colour. Without one, it shows the same colour from another type, then the main photos.</div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 6 }}>
        <Field label="Type"><select value={mType} onChange={(e) => setMType(e.target.value)}>{types.filter((t) => rows[t.key]?.on).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></Field>
        <Field label="Colour"><select value={mColour} onChange={(e) => setMColour(e.target.value)}>{mColours.map((c) => <option key={c.key} value={c.key}>{c.name}{mockups[mType]?.[c.key]?.length ? ' ✓' : ''}</option>)}</select></Field>
        {!!mColour && <label className="btn ghost sm" style={{ cursor: 'pointer' }}>+ Mockups
          <input type="file" accept="image/*" multiple hidden onChange={async (e) => { const u = await uploadImages(Array.from(e.target.files ?? [])); setMList([...mList, ...u].slice(0, 8)); }} />
        </label>}
      </div>
      {thumbs(mList, setMList)}

      <div style={{ fontWeight: 700, margin: '14px 0 6px' }}>Print files for Urbancrew (hidden from buyers)</div>
      <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Paste Google Drive links (folder set to "Anyone with the link can view"). These fill sheet columns G–M.</div>
      <Field label="H · Front design file link"><input value={pf.front_file} onChange={(e) => setP({ front_file: e.target.value })} placeholder="https://drive.google.com/file/d/…/view" /></Field>
      <div className="grid2">
        <Field label="G · Front print size">
          <select value={pf.front_size} onChange={(e) => setP({ front_size: e.target.value as any })}>
            <option value="">—</option><option value="pocket">Pocket</option><option value="chest">Chest</option><option value="a4">A4</option><option value="a3">A3</option>
          </select>
        </Field>
        <div style={{ display: 'flex', gap: 8 }}>
          <Field label="Width cm"><input type="number" value={pf.front_w_cm} onChange={(e) => setP({ front_w_cm: e.target.value })} style={{ width: 80 }} /></Field>
          <Field label="Height cm"><input type="number" value={pf.front_h_cm} onChange={(e) => setP({ front_h_cm: e.target.value })} style={{ width: 80 }} /></Field>
        </div>
      </div>
      {a3Note && <div className="badge b-warn" style={{ marginBottom: 6 }}>Wider/taller than A4 (21 × 29.7 cm), so it is charged as A3</div>}
      <Field label="Light-ink front file for light colours (optional)"><input value={pf.light_front_file} onChange={(e) => setP({ light_front_file: e.target.value })} /></Field>
      <Field label="I · Back design file link (back is always A3, ₹90)"><input value={pf.back_file} onChange={(e) => setP({ back_file: e.target.value })} /></Field>
      <div className="grid2">
        <Field label="J · Front mockup link"><input value={pf.front_mockup} onChange={(e) => setP({ front_mockup: e.target.value })} /></Field>
        <Field label="K · Back mockup link"><input value={pf.back_mockup} onChange={(e) => setP({ back_mockup: e.target.value })} /></Field>
      </div>
      <Field label="M · Neck label file link (₹5, leave blank for none)"><input value={pf.neck_label} onChange={(e) => setP({ neck_label: e.target.value })} /></Field>
    </Modal>
  );
}

// ---------------------------------------------------------------- Rates & settings
function Rates() {
  const [rates, setRates] = useState<Rate[] | null>(null);
  const [s, setS] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    const [r, st] = await Promise.all([
      supabase.from('apparel_rates').select('*').order('sort'),
      supabase.from('urbancrew_settings').select('*').eq('id', 1).maybeSingle(),
    ]);
    setRates((r.data ?? []) as Rate[]); setS(st.data ?? {});
  }
  useEffect(() => { load(); }, []);
  const groups = useMemo(() => ({
    blank: (rates ?? []).filter((r) => r.kind === 'blank'), print: (rates ?? []).filter((r) => r.kind === 'print'), tax: (rates ?? []).filter((r) => r.kind === 'tax'),
  }), [rates]);
  if (!rates || !s) return <Loading />;

  async function saveAll() {
    setBusy(true);
    const sheetId = String(s.sheet_id ?? '').match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] ?? String(s.sheet_id ?? '').trim();
    const now = new Date().toISOString();
    const r1 = await supabase.from('apparel_rates').upsert(rates!.map((r) => ({ ...r, price: Number(r.price) || 0, updated_at: now })));
    const r2 = await supabase.from('urbancrew_settings').update({
      auto_send: !!s.auto_send, sheet_id: sheetId, wa_to: String(s.wa_to ?? '').replace(/\D/g, ''), wa_template: String(s.wa_template ?? '').trim(),
      wa_lang: String(s.wa_lang ?? 'en').trim(), pickup_location: String(s.pickup_location ?? '').trim(), pickup_address: String(s.pickup_address ?? '').trim(), updated_at: now,
    }).eq('id', 1);
    setBusy(false);
    if (r1.error || r2.error) alert((r1.error ?? r2.error)!.message); else { alert('Saved.'); load(); }
  }
  const setRate = (key: string, price: string) => setRates(rates.map((r) => (r.key === key ? { ...r, price: price as any } : r)));
  const block = (title: string, list: Rate[], unit = '₹') => (
    <div className="card" style={{ padding: 14 }}>
      <div style={{ fontWeight: 700, marginBottom: 8 }}>{title}</div>
      {list.map((r) => (
        <div key={r.key} style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 6 }}>
          <span style={{ minWidth: 240 }}>{r.label}</span>{unit}
          <input type="number" step="0.01" value={r.price} onChange={(e) => setRate(r.key, e.target.value)} style={{ width: 100 }} />
        </div>
      ))}
    </div>
  );
  return (
    <>
      {block('Urbancrew blank prices (before GST)', groups.blank)}
      {block('Print prices (back print is always A3; fronts wider than A4 are charged as A3)', groups.print)}
      {block('GST', groups.tax, '%')}
      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Sheet, WhatsApp and Shiprocket</div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8 }}>
          <input type="checkbox" checked={!!s.auto_send} onChange={(e) => setS({ ...s, auto_send: e.target.checked })} /> Send automatically every day at 6 PM (otherwise only when you press Send now)
        </label>
        <Field label="Urbancrew order sheet (paste the link or ID)"><input value={s.sheet_id ?? ''} onChange={(e) => setS({ ...s, sheet_id: e.target.value })} placeholder="https://docs.google.com/spreadsheets/d/…" /></Field>
        <div className="grid2">
          <Field label="Urbancrew WhatsApp number"><input value={s.wa_to ?? ''} onChange={(e) => setS({ ...s, wa_to: e.target.value })} /></Field>
          <Field label="Shiprocket pickup location name (exactly as in Shiprocket)"><input value={s.pickup_location ?? ''} onChange={(e) => setS({ ...s, pickup_location: e.target.value })} /></Field>
        </div>
        <Field label="Urbancrew pickup address (add this in Shiprocket; your own address is the RTO/return address)"><input value={s.pickup_address ?? ''} onChange={(e) => setS({ ...s, pickup_address: e.target.value })} /></Field>
        <div className="grid2">
          <Field label="Approved WhatsApp template name"><input value={s.wa_template ?? ''} onChange={(e) => setS({ ...s, wa_template: e.target.value })} /></Field>
          <Field label="Template language code"><input value={s.wa_lang ?? ''} onChange={(e) => setS({ ...s, wa_lang: e.target.value })} /></Field>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>Template text to get approved: "Rooster Club orders for {'{{1}}'}: {'{{2}}'} items, our estimate ₹{'{{3}}'}. Sheet: {'{{4}}'}. Please confirm the amount to pay."</div>
      </div>
      <button className="btn" disabled={busy} onClick={saveAll}>{busy ? 'Saving…' : 'Save rates & settings'}</button>
    </>
  );
}
