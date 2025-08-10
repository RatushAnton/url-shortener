import { BrowserRouter, Routes, Route, Link, useNavigate } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { useAuth } from './store';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

function normalizeUrl(u){
  if(!u) return '';
  let s = u.trim();
  if(!/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s;
}

/* -------------------- AUTH PAGE -------------------- */
function AuthPage() {
  const nav = useNavigate();
  const setUser = useAuth(s=>s.setUser);
  const [mode,setMode]=useState('login');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [err, setErr] = useState('');

  async function submit(e){
    e.preventDefault();
    setErr('');
    try {
      const res = await api.post(`/auth/${mode}`, { email, password });
      setUser(res.data);
      nav('/dashboard');
    } catch (e) {
      const data = e?.response?.data;
      const fieldErrs = data?.fieldErrors
        ? Object.entries(data.fieldErrors).map(([k,v])=>`${k}: ${Array.isArray(v)?v.join(', '):v}`).join(' | ')
        : null;
      setErr(data?.message || fieldErrs || 'Authentication failed');
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-950 text-neutral-100">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 p-6 rounded-xl bg-neutral-900">
        <h1 className="text-xl font-semibold">{mode==='login'?'Login':'Register'}</h1>
        {err && <div className="text-sm text-red-300">{err}</div>}
        <input className="w-full p-2 bg-neutral-800 rounded" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
        <input className="w-full p-2 bg-neutral-800 rounded" placeholder="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} />
        <button className="w-full p-2 rounded bg-white text-black">{mode==='login'?'Login':'Create account'}</button>
        <button type="button" className="w-full text-sm text-neutral-400" onClick={()=>setMode(mode==='login'?'register':'login')}>
          Switch to {mode==='login'?'Register':'Login'}
        </button>
      </form>
    </div>
  );
}

/* -------------------- CHART -------------------- */
function Chart({ linkId }) {
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(false);

  async function load(){
    if(!linkId) return;
    setLoading(true);
    try {
      const offset = new Date().getTimezoneOffset();
      const {data} = await api.get(`/analytics/links/${linkId}/daily`, { params: { offset } });
      setRows(data.map(r=>({ day: r.day, count: Number(r.count) })));
    } finally {
      setLoading(false);
    }
  }

  useEffect(()=>{ load(); },[linkId]);

  if(!linkId) return null;
  return (
    <div className="h-64 bg-neutral-900 rounded p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm text-neutral-400">Daily clicks</div>
        <button onClick={load} className="text-xs px-2 py-1 rounded bg-white text-black">
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <ResponsiveContainer width="100%" height="85%">
        <LineChart data={rows}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="day" />
          <YAxis allowDecimals={false}/>
          <Tooltip />
          <Line type="monotone" dataKey="count" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* -------------------- DASHBOARD -------------------- */
function Dashboard(){
  const [links, setLinks] = useState([]);
  const [slug, setSlug] = useState('');
  const [target, setTarget] = useState('');
  const [selected,setSelected]=useState(null);
  const [msg,setMsg]=useState('');
  const [summaries, setSummaries] = useState({}); // { [linkId]: { total, last24h, lastClick } }
  const [qrUrls, setQrUrls] = useState({});       // { [linkId]: objectUrl }
  const [hoverQR, setHoverQR] = useState(null);   // { id, x, y } | null

  async function loadLinks(){
    const {data} = await api.get('/links');
    setLinks(data);
    if(data.length && !selected) setSelected(data[0].id);
    // fetch summaries in the background
    data.forEach(async (l) => {
      try {
        const {data: s} = await api.get(`/analytics/links/${l.id}/summary`);
        setSummaries(prev => ({...prev, [l.id]: s}));
      } catch {}
    });
  }
  useEffect(()=>{ loadLinks(); },[]);

  // --- QR helpers ---
  async function ensureQr(id) {
    if (qrUrls[id]) return;
    try {
      const { data } = await api.get(`/links/${id}/qr?scale=5&margin=1`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      setQrUrls(prev => ({ ...prev, [id]: url }));
    } catch {}
  }
  // load QR for currently selected link
  useEffect(() => { if (selected) ensureQr(selected); }, [selected]);
  // cleanup object URLs on unmount
  useEffect(() => () => { Object.values(qrUrls).forEach(u => URL.revokeObjectURL(u)); }, []);

  async function create(e){
    e.preventDefault();
    setMsg('');
    let s = normalizeUrl(target);
    try { new URL(s); } catch { setMsg('Please enter a valid URL (e.g., https://example.com)'); return; }
    try {
      const body = slug.trim() ? { slug: slug.trim(), target: s } : { target: s };
      const {data} = await api.post('/links', body);
      setSlug(''); setTarget('');
      setLinks([data, ...links]);
      setSelected(data.id);
      const {data: sum} = await api.get(`/analytics/links/${data.id}/summary`);
      setSummaries(prev => ({...prev, [data.id]: sum}));
    } catch (e) {
      const m = e?.response?.data?.message || 'Failed to create link';
      setMsg(m);
    }
  }

  async function del(id){
    setMsg('');
    try {
      await api.delete('/links/'+id);
      const filtered = links.filter(l=>l.id!==id);
      setLinks(filtered);
      const next = filtered[0]?.id || null;
      setSelected(next);
      setSummaries(prev => { const p={...prev}; delete p[id]; return p; });
      // revoke and remove cached QR
      const u = qrUrls[id];
      if (u) URL.revokeObjectURL(u);
      setQrUrls(prev => { const p = { ...prev }; delete p[id]; return p; });
    } catch {
      setMsg('Failed to delete link');
    }
  }

  const selectedLink = useMemo(()=>links.find(l=>l.id===selected),[links,selected]);

  async function downloadQR(l){
    try {
      const { data } = await api.get(`/links/${l.id}/qr?scale=6`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${l.slug}-qr.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setMsg('Failed to fetch QR code');
    }
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <h1 className="text-2xl font-semibold">Your Links</h1>
        <form onSubmit={create} className="flex gap-2">
          <input className="flex-1 p-2 rounded bg-neutral-900" placeholder="Slug (optional)" value={slug} onChange={e=>setSlug(e.target.value)} />
          <input className="flex-[2] p-2 rounded bg-neutral-900" placeholder="Target URL (https://...)" value={target} onChange={e=>setTarget(e.target.value)} />
          <button className="px-4 rounded bg-white text-black">Shorten</button>
        </form>
        {msg && <div className="text-sm text-yellow-300">{msg}</div>}

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-1 space-y-2">
            {links.map(l=>{
              const s = summaries[l.id];
              return (
                <div
                  key={l.id}
                  role="button"
                  tabIndex={0}
                  onClick={()=>setSelected(l.id)}
                  onMouseEnter={()=>ensureQr(l.id)}         // lazy-load QR
                  className={`group relative w-full text-left p-3 rounded bg-neutral-900 border overflow-visible transition
                    ${selected===l.id ? 'border-white/40' : 'border-neutral-800 hover:border-neutral-700'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-mono">/{l.slug}</div>
                      <div className="text-xs text-neutral-400 truncate">{l.target}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="text-xs px-2 py-0.5 rounded bg-neutral-800">
                        {s ? `Total: ${s.total}` : '…'}
                      </div>

                      {/* QR thumbnail (hover shows fixed overlay) */}
                      <div
                        className="relative"
                        onMouseEnter={(e) => {
                          ensureQr(l.id);
                          const r = e.currentTarget.getBoundingClientRect();
                          setHoverQR({ id: l.id, x: r.right + 12, y: r.top + r.height / 2 });
                        }}
                        onMouseMove={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          setHoverQR(h => h && { ...h, x: r.right + 12, y: r.top + r.height / 2 });
                        }}
                        onMouseLeave={() => setHoverQR(null)}
                      >
                        {qrUrls[l.id]
                          ? <img src={qrUrls[l.id]} alt="QR" className="w-9 h-9 rounded bg-white p-1 shadow" draggable="false" />
                          : <div className="w-9 h-9 rounded bg-neutral-800" />
                        }
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 mt-2">
                    <a
                      className="underline text-xs"
                      href={`http://localhost:4000/${l.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={()=>{
                        setTimeout(async ()=>{
                          try {
                            const {data: sum} = await api.get(`/analytics/links/${l.id}/summary`);
                            setSummaries(prev => ({...prev, [l.id]: sum}));
                          } catch {}
                        }, 700);
                      }}
                    >
                      Open
                    </a>
                    <span className="text-neutral-600">•</span>
                    <button type="button" className="text-xs" onClick={() => downloadQR(l)}>QR</button>
                    <span className="text-neutral-600">•</span>
                    <button type="button" className="text-xs text-red-300"
                            onClick={(e)=>{ e.stopPropagation(); del(l.id); }}>
                      Delete
                    </button>
                  </div>

                  {s?.lastClick && (
                    <div className="text-[11px] text-neutral-500 mt-1">
                      Last click: {new Date(s.lastClick).toLocaleString()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="md:col-span-2 space-y-4">
            {selectedLink ? (
              <>
                <div className="p-4 rounded bg-neutral-900">
                  <div className="text-sm text-neutral-400">Selected</div>
                  <div className="font-mono text-lg">/{selectedLink.slug}</div>
                  <div className="text-xs text-neutral-400 break-all">{selectedLink.target}</div>
                </div>
                <Chart linkId={selectedLink.id}/>
              </>
            ) : (
              <div className="p-6 rounded bg-neutral-900 text-neutral-400">No link selected.</div>
            )}
          </div>
        </div>

        {/* Fixed-position hover QR preview (never cramped) */}
        {hoverQR && qrUrls[hoverQR.id] && (
          <div className="fixed z-50 pointer-events-none" style={{ top: hoverQR.y - 96, left: hoverQR.x }}>
            <div className="rounded-lg bg-white p-2 shadow-2xl ring-1 ring-black/10">
              <img src={qrUrls[hoverQR.id]} alt="QR preview" className="w-48 h-48" draggable="false" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------- APP -------------------- */
export default function App(){
  return (
    <BrowserRouter>
      <nav className="fixed top-0 left-0 right-0 p-3 bg-neutral-900/60 backdrop-blur border-b border-neutral-800 text-neutral-100">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link to="/">Shortly</Link>
          <Link to="/dashboard" className="text-sm">Dashboard</Link>
        </div>
      </nav>
      <div className="pt-14">
        <Routes>
          <Route path="/" element={<AuthPage/>}/>
          <Route path="/dashboard" element={<Dashboard/>}/>
        </Routes>
      </div>
    </BrowserRouter>
  );
}
