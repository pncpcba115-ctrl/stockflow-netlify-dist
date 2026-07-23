import { FormEvent, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle, ArrowDownUp, Boxes, Check, ChevronDown, ChevronLeft, ChevronRight,
  CircleUserRound, Clock3, Eye, EyeOff, Grid2X2, LayoutDashboard, LockKeyhole,
  LogOut, Menu, MoreHorizontal, PackageCheck, Pencil, Plus, Search, Settings2,
  ShieldCheck, Trash2, UserPlus, Users, Warehouse, X,
} from 'lucide-react'
import { demoMaterials, demoUser, demoUsers } from './data/demo'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { Material, MaterialStatus, Page, Profile, Role } from './types'

const navItems: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'receive', label: 'Receive material', icon: PackageCheck },
  { id: 'search', label: 'Material search', icon: Search },
  { id: 'users', label: 'User management', icon: Users },
]

const pageTitles: Record<Page, [string, string]> = {
  dashboard: ['Inventory overview', 'A live snapshot of your consumable materials'],
  receive: ['Receive material', 'Record a new consumable lot into inventory'],
  search: ['Material search', 'Find stock, review lots, and update material status'],
  users: ['User management', 'Manage access, roles, and delete permissions'],
}

const statuses: MaterialStatus[] = ['New', 'Open', 'Using', 'Finished']
const storageKey = 'pnc-stockflow-materials-v1'
const createUserFunctionName = import.meta.env.VITE_CREATE_USER_FUNCTION || 'create-user'
const normalizeUsername = (value: string) => value.trim().toLowerCase().split('@')[0].replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '')
const formatDate = (v: string) => v ? new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).format(new Date(`${v}T12:00:00`)) : '—'
const today = () => new Date().toISOString().slice(0, 10)
const fromMaterialRow = (r: Record<string, unknown>): Material => ({ id: String(r.id), receivedDate: String(r.received_date), internalPartNumber: String(r.internal_part_number || ''), manufacturingPartNumber: String(r.manufacturing_part_number), manufacturer: String(r.manufacturer), quantity: Number(r.quantity), lotCode: String(r.lot_code || ''), dateCode: String(r.date_code || ''), expiryDate: String(r.expiry_date || ''), storageLocation: String(r.storage_location || ''), miscInfo: String(r.misc_info || ''), receiver: String(r.receiver_name), status: r.status as MaterialStatus, createdAt: String(r.created_at) })
const fromProfileRow = (r: Record<string, unknown>): Profile => ({ id: String(r.id), firstName: String(r.first_name), lastName: String(r.last_name), department: String(r.department || ''), username: String(r.username), role: r.role as Role, canDelete: Boolean(r.can_delete), active: Boolean(r.active) })
const formatCreateUserError = async (error: unknown) => {
  const response = (error as { context?: unknown })?.context
  if (response instanceof Response) {
    const text = await response.text()
    if (text) {
      try {
        const parsed = JSON.parse(text) as { error?: string; message?: string }
        return parsed.error || parsed.message || text
      } catch {
        return text
      }
    }
  }
  if (error instanceof Error && error.message.includes('Failed to send a request')) {
    return `User creation function is not deployed in this Supabase project. Deploy the ${createUserFunctionName} Edge Function, then try again.`
  }
  return error instanceof Error ? error.message : 'Could not create user'
}

function StatusBadge({ status }: { status: MaterialStatus }) {
  return <span className={`status status-${status.toLowerCase()}`}><i />{status}</span>
}

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => { const id = setTimeout(onClose, 3200); return () => clearTimeout(id) }, [onClose])
  return <div className="toast"><span className="toast-check"><Check size={14} /></span>{message}<button onClick={onClose}><X size={15} /></button></div>
}

function App() {
  const [page, setPage] = useState<Page>('dashboard')
  const [mobileNav, setMobileNav] = useState(false)
  const [materials, setMaterials] = useState<Material[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '') || demoMaterials } catch { return demoMaterials }
  })
  const [users, setUsers] = useState<Profile[]>(demoUsers)
  const [selectedPart, setSelectedPart] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [currentUser, setCurrentUser] = useState<Profile | null>(isSupabaseConfigured ? null : demoUser)
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured)
  const [loadError, setLoadError] = useState('')

  useEffect(() => { if (!isSupabaseConfigured) localStorage.setItem(storageKey, JSON.stringify(materials)) }, [materials])
  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const load = async (sessionUserId?: string | null) => {
      try {
        setLoadError('')
        let userId = sessionUserId
        if (userId === undefined) {
          const { data: sessionData, error: sessionError } = await client.auth.getSession()
          if (sessionError) throw sessionError
          userId = sessionData.session?.user.id ?? null
        }
        if (!userId) {
          if (active) setCurrentUser(null)
          return
        }
        const [profileResult, materialResult, teamResult] = await Promise.all([
          client.from('profiles').select('*').eq('id', userId).single(),
          client.from('materials').select('*').order('received_date', { ascending: false }),
          client.from('profiles').select('*').order('first_name'),
        ])
        if (profileResult.error) throw new Error(`Profile: ${profileResult.error.message}`)
        if (!profileResult.data) throw new Error('No StockFlow profile was found for this account.')
        if (materialResult.error) throw new Error(`Materials: ${materialResult.error.message}`)
        if (teamResult.error) throw new Error(`Users: ${teamResult.error.message}`)
        if (!active) return
        setCurrentUser(fromProfileRow(profileResult.data))
        setMaterials((materialResult.data || []).map(fromMaterialRow))
        setUsers((teamResult.data || []).map(fromProfileRow))
      } catch (error) {
        if (!active) return
        setCurrentUser(null)
        setLoadError(error instanceof Error ? error.message : 'StockFlow could not load your workspace.')
      } finally {
        if (active) setAuthReady(true)
      }
    }
    void load()
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => { if (active) void load(session?.user.id ?? null) }, 0)
    })
    return () => { active = false; data.subscription.unsubscribe() }
  }, [])
  const navigate = (next: Page) => { setPage(next); setSelectedPart(null); setMobileNav(false) }
  const title = selectedPart ? ['Lot details', selectedPart] : pageTitles[page]

  if (!authReady) return <div className="loading-screen"><img src="/logo.png" alt="PNC" /><span>Loading StockFlow…</span></div>
  if (loadError) return <WorkspaceError message={loadError} />
  if (!currentUser) return <LoginScreenPcb onLogin={() => setAuthReady(false)} />

  const receiveMaterial = async (incoming: Material[]) => {
    let received = incoming
    if (supabase) {
      const { data, error } = await supabase.from('materials').insert(incoming.map(m => ({ received_date: m.receivedDate, internal_part_number: m.internalPartNumber, manufacturing_part_number: m.manufacturingPartNumber, manufacturer: m.manufacturer, quantity: m.quantity, lot_code: m.lotCode, date_code: m.dateCode, expiry_date: m.expiryDate || null, storage_location: m.storageLocation, misc_info: m.miscInfo, receiver_name: m.receiver, created_by: currentUser.id }))).select()
      if (error) { setToast(error.message); return }
      received = (data || []).map(fromMaterialRow)
    }
    setMaterials(v => [...received, ...v]); setToast(`${received.length} lot${received.length === 1 ? '' : 's'} received successfully`); navigate('search')
  }
  const updateMaterials = async (next: Material[]) => {
    const changed = next.find(n => materials.some(m => m.id === n.id && (m.status !== n.status || m.expiryDate !== n.expiryDate)))
    if (supabase && changed) { const { error } = await supabase.from('materials').update({ status: changed.status, expiry_date: changed.expiryDate || null }).eq('id', changed.id); if (error) { setToast(error.message); return } }
    setMaterials(next); setToast('Lot record updated')
  }
  const splitFinishedMaterial = async (id: string, finishedQty: number, expiryDate: string) => {
    const lot = materials.find(m => m.id === id)
    if (!lot) return
    if (finishedQty <= 0 || finishedQty > lot.quantity) { setToast('Finished quantity must be between 1 and the lot quantity'); return }
    if (finishedQty === lot.quantity) { await updateMaterials(materials.map(m => m.id === id ? { ...m, status: 'Finished', expiryDate } : m)); return }
    const remaining: Material = { ...lot, quantity: lot.quantity - finishedQty }
    const finished: Material = { ...lot, id: crypto.randomUUID(), quantity: finishedQty, expiryDate, status: 'Finished', createdAt: new Date().toISOString() }
    if (supabase) {
      const { error: updateError } = await supabase.from('materials').update({ quantity: remaining.quantity }).eq('id', lot.id)
      if (updateError) { setToast(updateError.message); return }
      const { data, error: insertError } = await supabase.from('materials').insert({ received_date: finished.receivedDate, internal_part_number: finished.internalPartNumber, manufacturing_part_number: finished.manufacturingPartNumber, manufacturer: finished.manufacturer, quantity: finished.quantity, lot_code: finished.lotCode, date_code: finished.dateCode, expiry_date: finished.expiryDate || null, storage_location: finished.storageLocation, misc_info: finished.miscInfo, receiver_name: finished.receiver, status: 'Finished', created_by: currentUser.id }).select().single()
      if (insertError) { setToast(insertError.message); return }
      finished.id = data.id
      finished.createdAt = data.created_at
    }
    setMaterials(v => [finished, ...v.map(m => m.id === id ? remaining : m)])
    setToast(`${finishedQty} qty marked Finished; ${remaining.quantity} qty remains active`)
  }
  const deleteMaterial = async (id: string) => {
    if (supabase) { const { error } = await supabase.from('materials').delete().eq('id', id); if (error) { setToast(error.message); return } }
    setMaterials(v => v.filter(m => m.id !== id)); setToast('Duplicate record deleted')
  }
  const createUser = async (profile: Omit<Profile, 'id' | 'active'> & { password: string }) => {
    if (supabase) { const { data, error } = await supabase.functions.invoke(createUserFunctionName, { body: { action: 'create', ...profile } }); if (error) throw new Error(await formatCreateUserError(error)); return { ...profile, id: data.id, active: true } as Profile }
    return { ...profile, id: crypto.randomUUID(), active: true } as Profile
  }
  const updateUserAdmin = async (id: string, updates: Partial<Pick<Profile, 'role' | 'canDelete' | 'active'>> & { password?: string }) => {
    if (supabase) {
      const { data, error } = await supabase.functions.invoke(createUserFunctionName, { body: { action: 'update', userId: id, ...updates } })
      if (error) throw new Error(await formatCreateUserError(error))
      return fromProfileRow(data.profile)
    }
    const existing = users.find(u => u.id === id)
    return { ...existing!, ...updates } as Profile
  }

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-logo"><img src="/logo.png" alt="PNC" /></div><div><strong>StockFlow</strong><span>Consumables</span></div></div>
      <nav>
        <p className="nav-label">Workspace</p>
        {navItems.filter(n => n.id !== 'users' || currentUser.role === 'Admin').map(item => {
          const Icon = item.icon
          return <button key={item.id} className={page === item.id && !selectedPart ? 'active' : ''} onClick={() => navigate(item.id)}><Icon size={19} />{item.label}{item.id === 'search' && <span className="nav-count">{materials.length}</span>}</button>
        })}
      </nav>
      <div className="sidebar-foot">
        <div className="user-card"><span className="avatar">AM</span><div><strong>{currentUser.firstName} {currentUser.lastName}</strong><span>{currentUser.role} · {currentUser.department}</span></div><MoreHorizontal size={18} /></div>
        <button className="signout" onClick={() => supabase ? supabase.auth.signOut() : setToast('Demo session stays signed in')}><LogOut size={17} /> Sign out</button>
      </div>
    </aside>
    {mobileNav && <button className="nav-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}

    <main>
      <header className="topbar">
        <button className="menu-btn" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu /></button>
        <div><div className="breadcrumbs"><span>StockFlow</span><ChevronRight size={13} /><b>{selectedPart ? 'Material details' : title[0]}</b></div><h1>{title[0]}</h1><p>{title[1]}</p></div>
        <div className="top-actions"><span className={`connection ${isSupabaseConfigured ? 'live' : ''}`}><i />{isSupabaseConfigured ? 'Supabase live' : 'Demo workspace'}</span><button className="icon-btn" aria-label="Account"><CircleUserRound /></button></div>
      </header>

      <section className="content">
        {page === 'dashboard' && <Dashboard materials={materials} currentUser={currentUser} navigate={navigate} selectPart={(p) => { setSelectedPart(p); setPage('search') }} />}
        {page === 'receive' && <ReceiveMaterial currentUser={currentUser} users={users} onSave={receiveMaterial} />}
        {page === 'search' && !selectedPart && <MaterialSearch materials={materials} currentUser={currentUser} onSelect={setSelectedPart} />}
        {page === 'search' && selectedPart && <LotDetails part={selectedPart} materials={materials} currentUser={currentUser} onBack={() => setSelectedPart(null)} onUpdate={updateMaterials} onSplitFinish={splitFinishedMaterial} onDelete={deleteMaterial} />}
        {page === 'users' && <UserManagementAdmin users={users} setUsers={setUsers} onToast={setToast} onCreate={createUser} onUpdateUser={updateUserAdmin} />}
      </section>
    </main>
    {toast && <Toast message={toast} onClose={() => setToast('')} />}
  </div>
}

function WorkspaceError({ message }: { message: string }) {
  const signOut = async () => { await supabase?.auth.signOut(); window.location.reload() }
  return <div className="workspace-error"><div className="workspace-error-card"><span><AlertTriangle size={24} /></span><h1>Workspace could not load</h1><p>{message}</p><div><button className="secondary" onClick={signOut}>Sign out</button><button className="primary" onClick={() => window.location.reload()}>Try again</button></div><small>If this continues, confirm that schema.sql and your administrator profile were added to this Supabase project.</small></div></div>
}

function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    const normalizedIdentifier = identifier.trim().toLowerCase()
    const email = normalizedIdentifier.includes('@') ? normalizedIdentifier : `${normalizedIdentifier}@stockflow.pnc.local`
    const { error: authError } = await supabase!.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (authError) setError('Username or password is incorrect.')
    else onLogin()
  }
  return <div className="login-page"><section className="login-brand"><div><img src="/logo.png" alt="PNC Inc." /><span>StockFlow</span></div><div className="login-message"><span className="eyebrow">Materials, under control.</span><h1>Every lot.<br />Always traceable.</h1><p>A simpler way for PNC teams to receive, find, and manage consumable materials.</p></div><small>PNC Inc. · Internal inventory system</small></section><section className="login-form-wrap"><form className="login-form" onSubmit={submit}><span className="login-lock"><LockKeyhole size={22} /></span><h2>Welcome back</h2><p>Sign in to your StockFlow workspace.</p>{error && <div className="login-error"><AlertTriangle size={16} />{error}</div>}<Field label="Username or email" required><div className="input-prefix"><span>@</span><input autoFocus required value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="username or name@company.com" autoComplete="username" /></div></Field><Field label="Password" required><input required type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" /></Field><button className="primary login-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}<ChevronRight size={17} /></button><small>Need access? Contact your StockFlow administrator.</small></form></section></div>
}

function LoginScreenPcb({ onLogin }: { onLogin: () => void }) {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    const normalizedIdentifier = identifier.trim().toLowerCase()
    const email = normalizedIdentifier.includes('@') ? normalizedIdentifier : `${normalizedIdentifier}@stockflow.pnc.local`
    const { error: authError } = await supabase!.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (authError) setError('Username or password is incorrect.')
    else onLogin()
  }
  return <div className="login-page login-page-pcb">
    <section className="login-brand">
      <div className="login-brand-mark"><span>StockFlow</span></div>
      <div className="login-pcb" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
      <div className="login-message"><span className="eyebrow">Materials, under control.</span><h1>Every lot.<br />Always traceable.</h1><p>A simpler way for PNC teams to receive, find, and manage consumable materials.</p></div>
      <small>PNC Inc. - Internal inventory system</small>
    </section>
    <section className="login-form-wrap">
      <form className="login-form" onSubmit={submit}>
        <div className="login-form-logo"><img src="/logo.png" alt="PNC Inc." /><span>StockFlow</span></div>
        <span className="login-lock"><LockKeyhole size={22} /></span>
        <h2>Welcome back</h2>
        <p>Sign in to your StockFlow workspace.</p>
        {error && <div className="login-error"><AlertTriangle size={16} />{error}</div>}
        <Field label="Username or email" required><div className="input-prefix"><span>@</span><input autoFocus required value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="username or name@company.com" autoComplete="username" /></div></Field>
        <Field label="Password" required><input required type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" /></Field>
        <button className="primary login-submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}<ChevronRight size={17} /></button>
        <small>Need access? Contact your StockFlow administrator.</small>
      </form>
    </section>
  </div>
}

function Dashboard({ materials, currentUser, navigate, selectPart }: { materials: Material[]; currentUser: Profile; navigate: (p: Page) => void; selectPart: (p: string) => void }) {
  const active = materials.filter(m => m.status !== 'Finished')
  const finished = materials.filter(m => m.status === 'Finished').length
  const expiring = active.filter(m => new Date(m.expiryDate).getTime() - Date.now() < 1000 * 60 * 60 * 24 * 180).length
  const totalQty = active.reduce((s, m) => s + m.quantity, 0)
  const recent = [...materials].filter(m => m.status === 'New').sort((a, b) => b.receivedDate.localeCompare(a.receivedDate)).slice(0, 5)
  const currentDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())
  return <>
    <div className="hero-strip"><div><span className="eyebrow">{currentDate}</span><h2>Good morning, {currentUser.firstName}.</h2><p>Here’s what’s happening in your materials room today.</p></div><button className="primary" onClick={() => navigate('receive')}><Plus size={18} /> Receive material</button></div>
    <div className="metrics">
      <Metric icon={Boxes} label="Active lots" value={active.length} note={`${new Set(active.map(m => m.manufacturingPartNumber)).size} unique materials`} tone="blue" />
      <Metric icon={Warehouse} label="Available quantity" value={totalQty} note="Across all active lots" tone="violet" />
      <Metric icon={Clock3} label="Expiring soon" value={expiring} note="Within the next 180 days" tone="amber" />
      <Metric icon={PackageCheck} label="Finished lots" value={finished} note="Locked from changes" tone="green" />
    </div>
    <div className="dashboard-grid">
      <section className="panel recent-panel"><div className="panel-head"><div><h3>Recent receipts</h3><p>Latest materials added to inventory</p></div><button className="text-btn" onClick={() => navigate('search')}>View all <ChevronRight size={15} /></button></div>
        <div className="recent-list">{recent.map(m => <button className="recent-row" key={m.id} onClick={() => selectPart(m.manufacturingPartNumber)}><span className="material-icon"><Boxes size={19} /></span><span className="recent-main"><strong>{m.manufacturingPartNumber}</strong><small>{m.manufacturer} · {m.lotCode}</small></span><span className="recent-date">{formatDate(m.receivedDate)}</span><span className="qty-pill">{m.quantity} qty</span><StatusBadge status={m.status} /><ChevronRight size={17} /></button>)}</div>
      </section>
      <section className="panel stock-panel"><div className="panel-head"><div><h3>Stock by status</h3><p>Active lot distribution</p></div></div>
        <div className="donut-wrap"><div className="donut"><div><strong>{active.length}</strong><span>Active lots</span></div></div></div>
        <div className="legend">{statuses.slice(0, 3).map(s => { const count = materials.filter(m => m.status === s).length; return <div key={s}><span><i className={`dot dot-${s.toLowerCase()}`} />{s}</span><b>{count}</b></div> })}</div>
      </section>
    </div>
  </>
}

function Metric({ icon: Icon, label, value, note, tone }: { icon: typeof Boxes; label: string; value: number; note: string; tone: string }) {
  return <article className="metric"><span className={`metric-icon ${tone}`}><Icon size={21} /></span><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div></article>
}

type ReceiveLotForm = { id: string; quantity: string; lotCode: string; dateCode: string; expiryDate: string; storageLocation: string; miscInfo: string }
const blankReceiveLot = (quantity = '1'): ReceiveLotForm => ({ id: crypto.randomUUID(), quantity, lotCode: '', dateCode: '', expiryDate: '', storageLocation: '', miscInfo: '' })

function ReceiveMaterial({ currentUser, users, onSave }: { currentUser: Profile; users: Profile[]; onSave: (m: Material[]) => void }) {
  const [otherReceiver, setOtherReceiver] = useState(false)
  const [form, setForm] = useState({ receivedDate: today(), internalPartNumber: '', manufacturingPartNumber: '', manufacturer: '', quantity: '1', receiver: `${currentUser.firstName} ${currentUser.lastName}` })
  const [lots, setLots] = useState<ReceiveLotForm[]>([blankReceiveLot()])
  const [formError, setFormError] = useState('')
  const update = (name: string, value: string) => setForm(v => ({ ...v, [name]: value }))
  const updateLot = (id: string, name: keyof ReceiveLotForm, value: string) => setLots(v => v.map(l => l.id === id ? { ...l, [name]: value } : l))
  const addLot = () => setLots(v => [...v, blankReceiveLot('')])
  const removeLot = (id: string) => setLots(v => v.length === 1 ? v : v.filter(l => l.id !== id))
  const clearForm = () => { setForm(v => ({ ...v, internalPartNumber: '', manufacturingPartNumber: '', manufacturer: '', quantity: '1' })); setLots([blankReceiveLot()]); setFormError('') }
  const submit = (e: FormEvent) => {
    e.preventDefault(); setFormError('')
    const totalQty = Number(form.quantity)
    const lotQty = lots.reduce((sum, lot) => sum + Number(lot.quantity || 0), 0)
    if (!Number.isFinite(totalQty) || totalQty <= 0) { setFormError('Total quantity must be greater than 0.'); return }
    if (lots.some(lot => !Number.isFinite(Number(lot.quantity)) || Number(lot.quantity) <= 0)) { setFormError('Each lot quantity must be greater than 0.'); return }
    if (lotQty !== totalQty) { setFormError(`Lot quantities must equal the received quantity. Current lots total ${lotQty}, but received quantity is ${totalQty}.`); return }
    onSave(lots.map(lot => ({ id: crypto.randomUUID(), receivedDate: form.receivedDate, internalPartNumber: form.internalPartNumber, manufacturingPartNumber: form.manufacturingPartNumber, manufacturer: form.manufacturer, quantity: Number(lot.quantity), lotCode: lot.lotCode, dateCode: lot.dateCode, expiryDate: lot.expiryDate, storageLocation: lot.storageLocation, miscInfo: lot.miscInfo, receiver: form.receiver, status: 'New', createdAt: new Date().toISOString() })))
  }
  return <div className="form-layout">
    <form className="panel receive-form" onSubmit={submit}>
      <div className="form-section-title"><span>01</span><div><h3>Material identification</h3><p>Enter the manufacturer and part details.</p></div></div>
      <div className="form-grid">
        <Field label="Date received" required><input type="date" value={form.receivedDate} onChange={e => update('receivedDate', e.target.value)} required /></Field>
        <Field label="Internal part number"><input placeholder="e.g. CHM-00142" value={form.internalPartNumber} onChange={e => update('internalPartNumber', e.target.value)} /></Field>
        <Field label="Manufacturing part number" required wide><input placeholder="e.g. SAC305-T3-500G" value={form.manufacturingPartNumber} onChange={e => update('manufacturingPartNumber', e.target.value)} required /></Field>
        <Field label="Manufacturer" required><input placeholder="e.g. Indium Corp." value={form.manufacturer} onChange={e => update('manufacturer', e.target.value)} required /></Field>
        <Field label="Total quantity received" required><input min="1" type="number" value={form.quantity} onChange={e => { update('quantity', e.target.value); if (lots.length === 1) updateLot(lots[0].id, 'quantity', e.target.value) }} required /></Field>
      </div>
      <div className="form-divider" />
      <div className="form-section-title lot-section-head"><span>02</span><div><h3>Lot & storage details</h3><p>Add one line for each supplier lot and expiry date.</p></div><button type="button" className="secondary" onClick={addLot}><Plus size={17} /> Add lot</button></div>
      <div className="receive-lots">{lots.map((lot, index) => <section className="receive-lot-card" key={lot.id}>
        <div className="receive-lot-head"><div><span>LOT {String(index + 1).padStart(2, '0')}</span><strong>{lot.lotCode || 'New lot'}</strong></div>{lots.length > 1 && <button type="button" className="danger-icon" aria-label="Remove lot" onClick={() => removeLot(lot.id)}><Trash2 size={17} /></button>}</div>
        <div className="form-grid">
          <Field label="Lot quantity" required><input min="1" type="number" value={lot.quantity} onChange={e => updateLot(lot.id, 'quantity', e.target.value)} required /></Field>
          <Field label="Lot code"><input placeholder="Supplier lot code" value={lot.lotCode} onChange={e => updateLot(lot.id, 'lotCode', e.target.value)} /></Field>
          <Field label="Date code"><input placeholder="e.g. 2026-W28" value={lot.dateCode} onChange={e => updateLot(lot.id, 'dateCode', e.target.value)} /></Field>
          <Field label="Date of expiry"><input type="date" value={lot.expiryDate} onChange={e => updateLot(lot.id, 'expiryDate', e.target.value)} /></Field>
          <Field label="Storage location"><input placeholder="e.g. Cold Room - C-02" value={lot.storageLocation} onChange={e => updateLot(lot.id, 'storageLocation', e.target.value)} /></Field>
          <Field label="Misc. information" wide><textarea rows={3} placeholder="Handling notes, job reference, or other details" value={lot.miscInfo} onChange={e => updateLot(lot.id, 'miscInfo', e.target.value)} /></Field>
        </div>
      </section>)}</div>
      {formError && <div className="form-error"><AlertTriangle size={16} />{formError}</div>}
      <div className="form-divider" />
      <div className="form-section-title"><span>03</span><div><h3>Receiving information</h3><p>Confirm who physically received this material.</p></div></div>
      <div className="receiver-options"><label className={!otherReceiver ? 'selected' : ''}><input type="radio" checked={!otherReceiver} onChange={() => { setOtherReceiver(false); update('receiver', `${currentUser.firstName} ${currentUser.lastName}`) }} /><span className="avatar">AM</span><span><strong>{currentUser.firstName} {currentUser.lastName}</strong><small>Logged-in user</small></span><Check size={17} /></label><label className={otherReceiver ? 'selected' : ''}><input type="radio" checked={otherReceiver} onChange={() => { setOtherReceiver(true); update('receiver', '') }} /><span className="receiver-other"><UserPlus size={18} /></span><span><strong>Another person</strong><small>Select user or enter full name</small></span><Check size={17} /></label></div>
      {otherReceiver && <Field label="Receiver full name" required wide><input list="receivers" placeholder="Start typing a name…" value={form.receiver} onChange={e => update('receiver', e.target.value)} required /><datalist id="receivers">{users.map(u => <option key={u.id} value={`${u.firstName} ${u.lastName}`} />)}</datalist></Field>}
      <div className="form-actions"><button type="button" className="secondary" onClick={clearForm}>Clear</button><button className="primary" type="submit"><PackageCheck size={18} /> Receive material</button></div>
    </form>
    <aside className="form-tip"><div><ShieldCheck size={22} /></div><h3>Receiving checklist</h3><ul><li>Match the part number to the packing slip.</li><li>Confirm quantity and lot code.</li><li>Check the supplier expiry label.</li><li>Move temperature-sensitive stock promptly.</li></ul><p><LockKeyhole size={15} /> Finished records cannot be changed.</p></aside>
  </div>
}

function Field({ label, required, wide, children }: { label: string; required?: boolean; wide?: boolean; children: React.ReactNode }) {
  return <label className={`field ${wide ? 'wide' : ''}`}><span>{label}{required && <b> *</b>}</span>{children}</label>
}

type SearchColumn = { key: keyof Material; label: string; width: number }
const defaultColumns: SearchColumn[] = [
  { key: 'manufacturingPartNumber', label: 'Manufacturing part #', width: 210 },
  { key: 'internalPartNumber', label: 'Internal part #', width: 155 },
  { key: 'manufacturer', label: 'Manufacturer', width: 155 },
  { key: 'quantity', label: 'Qty', width: 100 },
  { key: 'lotCode', label: 'Lot code', width: 105 },
  { key: 'expiryDate', label: 'Expiry date', width: 145 },
  { key: 'storageLocation', label: 'Storage location', width: 190 },
  { key: 'status', label: 'Status', width: 120 },
]

const defaultSearchStatuses: MaterialStatus[] = ['New', 'Open', 'Using']
const searchStatusFilters: { label: string; value: MaterialStatus }[] = [{ label: 'New', value: 'New' }, { label: 'Open', value: 'Open' }, { label: 'Using', value: 'Using' }, { label: 'Close', value: 'Finished' }]

function MaterialSearch({ materials, currentUser, onSelect }: { materials: Material[]; currentUser: Profile; onSelect: (part: string) => void }) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: keyof Material; asc: boolean }>({ key: 'manufacturingPartNumber', asc: true })
  const columnStorageKey = `pnc-stockflow-columns-${currentUser.id}`
  const [visible, setVisible] = useState<Set<keyof Material>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(columnStorageKey) || '[]') as (keyof Material)[]
      if (saved.length) return new Set(saved)
    } catch {}
    return new Set(defaultColumns.map(c => c.key))
  })
  const [statusFilter, setStatusFilter] = useState<Set<MaterialStatus>>(new Set(defaultSearchStatuses))
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [widths, setWidths] = useState<Record<string, number>>(() => Object.fromEntries(defaultColumns.map(c => [c.key, c.width])))

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(columnStorageKey) || '[]') as (keyof Material)[]
      setVisible(saved.length ? new Set(saved) : new Set(defaultColumns.map(c => c.key)))
    } catch {
      setVisible(new Set(defaultColumns.map(c => c.key)))
    }
  }, [columnStorageKey])
  useEffect(() => {
    try { localStorage.setItem(columnStorageKey, JSON.stringify([...visible])) } catch {}
  }, [columnStorageKey, visible])

  const materialRows = useMemo(() => {
    return [...materials]
      .filter(m => statusFilter.has(m.status))
      .filter(m => `${m.internalPartNumber} ${m.manufacturingPartNumber} ${m.manufacturer}`.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => String(a[sort.key]).localeCompare(String(b[sort.key]), undefined, { numeric: true }) * (sort.asc ? 1 : -1))
  }, [materials, query, sort, statusFilter])
  const uniquePartCount = new Set(materialRows.map(m => m.manufacturingPartNumber)).size

  const resize = (key: string, start: number, x: number) => {
    const move = (e: MouseEvent) => setWidths(v => ({ ...v, [key]: Math.max(80, start + e.clientX - x) }))
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up)
  }
  const toggleSort = (key: keyof Material) => setSort(v => ({ key, asc: v.key === key ? !v.asc : true }))
  const toggleColumn = (key: keyof Material) => setVisible(v => { const n = new Set(v); n.has(key) ? n.delete(key) : n.add(key); return n })
  const toggleStatusFilter = (status: MaterialStatus) => setStatusFilter(v => { const n = new Set(v); n.has(status) ? n.delete(status) : n.add(status); return n })

  return <div className="search-page">
    <div className="search-controls"><div className="search-box"><Search size={19} /><input aria-label="Search materials" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search internal or manufacturing part number…" />{query && <button onClick={() => setQuery('')}><X size={16} /></button>}<kbd>⌘ K</kbd></div><div className="column-menu-wrap"><button className="secondary" onClick={() => setColumnsOpen(v => !v)}><Settings2 size={17} /> Columns <ChevronDown size={15} /></button>{columnsOpen && <div className="column-menu"><strong>Show columns</strong>{defaultColumns.map(c => <label key={c.key}><input type="checkbox" checked={visible.has(c.key)} onChange={() => toggleColumn(c.key)} />{visible.has(c.key) ? <Eye size={16} /> : <EyeOff size={16} />}{c.label}</label>)}</div>}</div></div>
    <div className="filter-tags">{searchStatusFilters.map(f => <button key={f.value} type="button" className={`filter-tag ${statusFilter.has(f.value) ? 'active' : ''}`} onClick={() => toggleStatusFilter(f.value)}><i className={`dot dot-${f.value.toLowerCase()}`} />{f.label}</button>)}</div>
    <div className="result-summary"><div><strong>{materialRows.length}</strong> line items <span>·</span> {uniquePartCount} unique materials</div><span>Click any row to view and edit its lots</span></div>
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr>{defaultColumns.filter(c => visible.has(c.key)).map(c => <th key={c.key} style={{ width: widths[c.key], minWidth: widths[c.key] }} onClick={() => toggleSort(c.key)}><span>{c.label}<ArrowDownUp size={13} /></span><i className="resizer" onMouseDown={e => { e.stopPropagation(); resize(c.key, widths[c.key], e.clientX) }} /></th>)}<th className="action-th" /></tr></thead><tbody>{materialRows.map(m => <tr key={m.id} className={m.status === 'Finished' ? 'finished-row' : ''} onClick={() => onSelect(m.manufacturingPartNumber)}>{defaultColumns.filter(c => visible.has(c.key)).map(c => <td key={c.key}>{c.key === 'manufacturingPartNumber' ? <div className="part-cell"><span><Boxes size={18} /></span><div><strong>{m.manufacturingPartNumber}</strong><small>Updated {formatDate(m.receivedDate)}</small></div></div> : c.key === 'quantity' ? <strong>{m.quantity}</strong> : c.key === 'lotCode' ? <span>{m.lotCode || '—'}</span> : c.key === 'expiryDate' ? formatDate(m.expiryDate) : c.key === 'status' ? <StatusBadge status={m.status} /> : String(m[c.key] || '—')}</td>)}<td><button className="edit-btn" aria-label={`Edit ${m.manufacturingPartNumber}`}><Pencil size={16} /></button></td></tr>)}</tbody></table>{materialRows.length === 0 && <div className="empty"><Search size={28} /><h3>No materials found</h3><p>Try a different status filter or part number.</p></div>}</div><div className="table-foot"><span>Showing {materialRows.length} line items</span><div><button disabled><ChevronLeft size={16} /></button><b>1</b><button disabled><ChevronRight size={16} /></button></div></div></section>
  </div>
}

function LotDetails({ part, materials, currentUser, onBack, onUpdate, onSplitFinish, onDelete }: { part: string; materials: Material[]; currentUser: Profile; onBack: () => void; onUpdate: (m: Material[]) => Promise<void>; onSplitFinish: (id: string, finishedQty: number, expiryDate: string) => Promise<void>; onDelete: (id: string) => void }) {
  const lots = materials.filter(m => m.manufacturingPartNumber === part)
  const first = lots[0]
  const [editing, setEditing] = useState<Record<string, Material>>(() => Object.fromEntries(lots.map(m => [m.id, { ...m }])))
  const [finishedQty, setFinishedQty] = useState<Record<string, string>>(() => Object.fromEntries(lots.map(m => [m.id, String(m.quantity)])))
  useEffect(() => {
    setEditing(Object.fromEntries(lots.map(m => [m.id, { ...m }])))
    setFinishedQty(Object.fromEntries(lots.map(m => [m.id, String(m.quantity)])))
  }, [materials, part])
  const activeQty = lots.filter(m => m.status !== 'Finished').reduce((s, m) => s + m.quantity, 0)
  const save = async (id: string) => {
    const original = lots.find(m => m.id === id)
    const row = editing[id] || original
    if (!original || !row) return
    if (original && row.status === 'Finished' && original.status !== 'Finished') {
      await onSplitFinish(id, Number(finishedQty[id] || original.quantity), row.expiryDate)
      return
    }
    await onUpdate(materials.map(m => m.id === id ? row : m))
  }
  return <div className="details-page">
    <button className="back-btn" onClick={onBack}><ChevronLeft size={18} /> Back to material search</button>
    <section className="part-summary"><span className="part-big-icon"><Boxes size={26} /></span><div><span className="eyebrow">Manufacturing part number</span><h2>{part}</h2><p>{first?.manufacturer} <span>·</span> Internal # {first?.internalPartNumber}</p></div><div className="summary-stat"><span>Available qty</span><strong>{activeQty}</strong></div><div className="summary-stat"><span>Lot records</span><strong>{lots.length}</strong></div></section>
    <div className="lock-note"><LockKeyhole size={18} /><div><strong>Finished quantities are locked</strong><span>Only the quantity marked Finished becomes read-only. Remaining quantity stays active.</span></div></div>
    <section className="panel lots-panel"><div className="panel-head"><div><h3>Material lot records</h3><p>Update expiry date and usage status for each individual receipt.</p></div></div>
      <div className="lot-cards">{lots.map((lot, index) => { const row = editing[lot.id] || lot; const locked = lot.status === 'Finished'; return <article key={lot.id} className={`lot-card ${locked ? 'lot-locked' : ''}`}>
        <div className="lot-head"><div><span>LOT {String(index + 1).padStart(2, '0')}</span><strong>{lot.lotCode || 'No lot code'}</strong></div><StatusBadge status={lot.status} />{locked && <span className="locked-label"><LockKeyhole size={13} /> Locked</span>}</div>
        <div className="lot-fields"><div><span>Received</span><strong>{formatDate(lot.receivedDate)}</strong></div><div><span>Quantity</span><strong>{lot.quantity}</strong></div><div><span>Date code</span><strong>{lot.dateCode || '—'}</strong></div><div><span>Storage</span><strong>{lot.storageLocation || '—'}</strong></div><div><span>Receiver</span><strong>{lot.receiver}</strong></div></div>
        <div className="lot-edit"><Field label="Material expiry date"><input type="date" value={row.expiryDate} disabled={locked} onChange={e => setEditing(v => ({ ...v, [lot.id]: { ...row, expiryDate: e.target.value } }))} /></Field><Field label="Status"><select value={row.status} disabled={locked} onChange={e => setEditing(v => ({ ...v, [lot.id]: { ...row, status: e.target.value as MaterialStatus } }))}>{statuses.map(s => <option key={s}>{s}</option>)}</select></Field>{row.status === 'Finished' && !locked && <Field label="Finished qty"><input type="number" min="1" max={lot.quantity} value={finishedQty[lot.id] || String(lot.quantity)} onChange={e => setFinishedQty(v => ({ ...v, [lot.id]: e.target.value }))} /></Field>}<button className="primary small" disabled={locked || (row.status === lot.status && row.expiryDate === lot.expiryDate)} onClick={() => save(lot.id)}>{locked ? <LockKeyhole size={16} /> : <Check size={16} />}{locked ? 'Locked' : 'Save'}</button>{currentUser.canDelete && <button className="danger-icon" disabled={locked} title={locked ? 'Finished records cannot be deleted' : 'Delete duplicate'} onClick={() => { if (confirm('Delete this duplicate lot record?')) onDelete(lot.id) }}><Trash2 size={17} /></button>}</div>
        {lot.miscInfo && <div className="lot-note"><strong>Note</strong>{lot.miscInfo}</div>}
      </article> })}</div>
    </section>
  </div>
}

function UserManagement({ users, setUsers, onToast, onCreate }: { users: Profile[]; setUsers: React.Dispatch<React.SetStateAction<Profile[]>>; onToast: (s: string) => void; onCreate: (p: Omit<Profile, 'id' | 'active'> & { password: string }) => Promise<Profile> }) {
  const [modal, setModal] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [form, setForm] = useState({ firstName: '', lastName: '', department: '', username: '', password: '', role: 'User' as Role, canDelete: false })
  const add = async (e: FormEvent) => { e.preventDefault(); try { const user = await onCreate(form); setUsers(v => [...v, user]); setModal(false); onToast(`${form.firstName} ${form.lastName} added successfully`) } catch (error) { onToast(await formatCreateUserError(error)) } }
  return <div className="users-page">
    <div className="page-action-row"><div><strong>{users.length} users</strong><span> {users.filter(u => u.active).length} active team members</span></div><button className="primary" onClick={() => setModal(true)}><UserPlus size={18} /> Add user</button></div>
    <section className="panel user-table"><div className="table-scroll"><table><thead><tr><th>User</th><th>Department</th><th>Username</th><th>Role</th><th>Delete rights</th><th>Status</th><th /></tr></thead><tbody>{users.map(u => <tr key={u.id}><td><div className="user-cell"><span className="avatar">{u.firstName[0]}{u.lastName[0]}</span><div><strong>{u.firstName} {u.lastName}</strong><small>{u.id === demoUser.id ? 'You' : 'Team member'}</small></div></div></td><td>{u.department || '—'}</td><td><code>@{u.username}</code></td><td><span className={`role role-${u.role.toLowerCase()}`}>{u.role === 'Admin' && <ShieldCheck size={14} />}{u.role}</span></td><td>{u.canDelete ? <span className="yes"><Check size={14} /> Allowed</span> : <span className="muted">Not allowed</span>}</td><td><span className="active-user"><i />Active</span></td><td><button className="edit-btn"><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table></div></section>
    {modal && <div className="modal-wrap" role="dialog" aria-modal="true"><button className="modal-scrim" onClick={() => setModal(false)} /><form className="modal" onSubmit={add}><div className="modal-head"><div><span className="modal-icon"><UserPlus size={21} /></span><div><h2>Add a new user</h2><p>Create their StockFlow access profile.</p></div></div><button type="button" onClick={() => setModal(false)}><X size={20} /></button></div><div className="modal-body"><div className="form-grid"><Field label="First name" required><input autoFocus required value={form.firstName} onChange={e => setForm(v => ({ ...v, firstName: e.target.value }))} placeholder="First name" /></Field><Field label="Last name" required><input required value={form.lastName} onChange={e => setForm(v => ({ ...v, lastName: e.target.value }))} placeholder="Last name" /></Field><Field label="Department"><input value={form.department} onChange={e => setForm(v => ({ ...v, department: e.target.value }))} placeholder="e.g. Warehouse" /></Field><Field label="Role" required><select value={form.role} onChange={e => setForm(v => ({ ...v, role: e.target.value as Role }))}><option>Admin</option><option>Supervisor</option><option>User</option></select></Field><Field label="Username" required wide><div className="input-prefix"><span>@</span><input required minLength={3} maxLength={50} pattern="[a-z0-9._-]{3,50}" value={form.username} onChange={e => setForm(v => ({ ...v, username: normalizeUsername(e.target.value) }))} placeholder="first.last" title="Use 3-50 lowercase letters, numbers, dots, underscores, or hyphens." /></div></Field><Field label="Temporary password" required wide><div className="password-input"><input type={showPassword ? 'text' : 'password'} minLength={8} required value={form.password} onChange={e => setForm(v => ({ ...v, password: e.target.value }))} placeholder="Minimum 8 characters" /><button type="button" onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></Field></div><label className="permission-toggle"><span><strong>Allow record deletion</strong><small>User can remove duplicate records that are not finished.</small></span><input type="checkbox" checked={form.canDelete} onChange={e => setForm(v => ({ ...v, canDelete: e.target.checked }))} /><i /></label><div className="security-note"><ShieldCheck size={18} /><span>Passwords are managed securely by Supabase Auth and are never stored in the application database.</span></div></div><div className="modal-actions"><button type="button" className="secondary" onClick={() => setModal(false)}>Cancel</button><button className="primary" type="submit"><UserPlus size={17} /> Add user</button></div></form></div>}
  </div>
}

function UserManagementAdmin({ users, setUsers, onToast, onCreate, onUpdateUser }: { users: Profile[]; setUsers: React.Dispatch<React.SetStateAction<Profile[]>>; onToast: (s: string) => void; onCreate: (p: Omit<Profile, 'id' | 'active'> & { password: string }) => Promise<Profile>; onUpdateUser: (id: string, updates: Partial<Pick<Profile, 'role' | 'canDelete' | 'active'>> & { password?: string }) => Promise<Profile> }) {
  const [addModal, setAddModal] = useState(false)
  const [editUser, setEditUser] = useState<Profile | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [addForm, setAddForm] = useState({ firstName: '', lastName: '', department: '', username: '', password: '', role: 'User' as Role, canDelete: false })
  const [editForm, setEditForm] = useState({ role: 'User' as Role, canDelete: false, active: true, password: '' })
  const openEdit = (u: Profile) => { setEditUser(u); setEditForm({ role: u.role, canDelete: u.canDelete, active: u.active, password: '' }); setShowPassword(false) }
  const add = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const user = await onCreate(addForm)
      setUsers(v => [...v, user])
      setAddModal(false)
      setAddForm({ firstName: '', lastName: '', department: '', username: '', password: '', role: 'User', canDelete: false })
      onToast(`${user.firstName} ${user.lastName} added successfully`)
    } catch (error) { onToast(await formatCreateUserError(error)) }
  }
  const saveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editUser) return
    try {
      const password = editForm.password.trim()
      const updated = await onUpdateUser(editUser.id, { role: editForm.role, canDelete: editForm.canDelete, active: editForm.active, ...(password ? { password } : {}) })
      setUsers(v => v.map(u => u.id === updated.id ? updated : u))
      setEditUser(null)
      onToast(password ? 'User updated and password changed' : 'User updated')
    } catch (error) { onToast(await formatCreateUserError(error)) }
  }
  return <div className="users-page">
    <div className="page-action-row"><div><strong>{users.length} users</strong><span> {users.filter(u => u.active).length} active team members</span></div><button className="primary" onClick={() => setAddModal(true)}><UserPlus size={18} /> Add user</button></div>
    <section className="panel user-table"><div className="table-scroll"><table><thead><tr><th>User</th><th>Department</th><th>Username</th><th>Role</th><th>Delete rights</th><th>Status</th><th /></tr></thead><tbody>{users.map(u => <tr key={u.id} className={!u.active ? 'inactive-row' : ''}><td><div className="user-cell"><span className="avatar">{u.firstName[0]}{u.lastName[0]}</span><div><strong>{u.firstName} {u.lastName}</strong><small>{u.id === demoUser.id ? 'You' : 'Team member'}</small></div></div></td><td>{u.department || '-'}</td><td><code>@{u.username}</code></td><td><span className={`role role-${u.role.toLowerCase()}`}>{u.role === 'Admin' && <ShieldCheck size={14} />}{u.role}</span></td><td>{u.canDelete ? <span className="yes"><Check size={14} /> Allowed</span> : <span className="muted">Not allowed</span>}</td><td><span className={`active-user ${!u.active ? 'inactive-user' : ''}`}><i />{u.active ? 'Active' : 'Inactive'}</span></td><td><button className="edit-btn" onClick={() => openEdit(u)} title="Edit user"><Pencil size={16} /></button></td></tr>)}</tbody></table></div></section>
    {addModal && <div className="modal-wrap" role="dialog" aria-modal="true"><button className="modal-scrim" onClick={() => setAddModal(false)} /><form className="modal" onSubmit={add}><div className="modal-head"><div><span className="modal-icon"><UserPlus size={21} /></span><div><h2>Add a new user</h2><p>Create their StockFlow access profile.</p></div></div><button type="button" onClick={() => setAddModal(false)}><X size={20} /></button></div><div className="modal-body"><div className="form-grid"><Field label="First name" required><input autoFocus required value={addForm.firstName} onChange={e => setAddForm(v => ({ ...v, firstName: e.target.value }))} placeholder="First name" /></Field><Field label="Last name" required><input required value={addForm.lastName} onChange={e => setAddForm(v => ({ ...v, lastName: e.target.value }))} placeholder="Last name" /></Field><Field label="Department"><input value={addForm.department} onChange={e => setAddForm(v => ({ ...v, department: e.target.value }))} placeholder="e.g. Warehouse" /></Field><Field label="Role" required><select value={addForm.role} onChange={e => setAddForm(v => ({ ...v, role: e.target.value as Role }))}><option>Admin</option><option>Supervisor</option><option>User</option></select></Field><Field label="Username" required wide><div className="input-prefix"><span>@</span><input required minLength={3} maxLength={50} pattern="[a-z0-9._-]{3,50}" value={addForm.username} onChange={e => setAddForm(v => ({ ...v, username: normalizeUsername(e.target.value) }))} placeholder="first.last" title="Use 3-50 lowercase letters, numbers, dots, underscores, or hyphens." /></div></Field><Field label="Temporary password" required wide><div className="password-input"><input type={showPassword ? 'text' : 'password'} minLength={8} required value={addForm.password} onChange={e => setAddForm(v => ({ ...v, password: e.target.value }))} placeholder="Minimum 8 characters" /><button type="button" onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></Field></div><label className="permission-toggle"><span><strong>Allow record deletion</strong><small>User can remove duplicate records that are not finished.</small></span><input type="checkbox" checked={addForm.canDelete} onChange={e => setAddForm(v => ({ ...v, canDelete: e.target.checked }))} /><i /></label><div className="security-note"><ShieldCheck size={18} /><span>Passwords are managed securely by Supabase Auth and are never stored in the application database.</span></div></div><div className="modal-actions"><button type="button" className="secondary" onClick={() => setAddModal(false)}>Cancel</button><button className="primary" type="submit"><UserPlus size={17} /> Add user</button></div></form></div>}
    {editUser && <div className="modal-wrap" role="dialog" aria-modal="true"><button className="modal-scrim" onClick={() => setEditUser(null)} /><form className="modal" onSubmit={saveEdit}><div className="modal-head"><div><span className="modal-icon"><Pencil size={21} /></span><div><h2>Edit user</h2><p>{editUser.firstName} {editUser.lastName} - @{editUser.username}</p></div></div><button type="button" onClick={() => setEditUser(null)}><X size={20} /></button></div><div className="modal-body"><div className="form-grid"><Field label="Role" required><select value={editForm.role} onChange={e => setEditForm(v => ({ ...v, role: e.target.value as Role }))}><option>Admin</option><option>Supervisor</option><option>User</option></select></Field><Field label="New password"><div className="password-input"><input type={showPassword ? 'text' : 'password'} minLength={8} value={editForm.password} onChange={e => setEditForm(v => ({ ...v, password: e.target.value }))} placeholder="Leave blank to keep current password" /><button type="button" onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></Field></div><label className="permission-toggle"><span><strong>Active user</strong><small>Inactive users cannot load the StockFlow workspace.</small></span><input type="checkbox" checked={editForm.active} onChange={e => setEditForm(v => ({ ...v, active: e.target.checked }))} /><i /></label><label className="permission-toggle"><span><strong>Allow record deletion</strong><small>User can remove duplicate records that are not finished.</small></span><input type="checkbox" checked={editForm.canDelete} onChange={e => setEditForm(v => ({ ...v, canDelete: e.target.checked }))} /><i /></label><div className="security-note"><ShieldCheck size={18} /><span>Use New password when an employee forgets their login. No reset email is required.</span></div></div><div className="modal-actions"><button type="button" className="secondary" onClick={() => setEditUser(null)}>Cancel</button><button className="primary" type="submit"><Check size={17} /> Save changes</button></div></form></div>}
  </div>
}

export default App
