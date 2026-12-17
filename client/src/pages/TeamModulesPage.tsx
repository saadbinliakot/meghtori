import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import '../teamModules.css';

const API='/api/v1/team-modules';
async function request<T>(path:string,method='GET',body?:unknown):Promise<T>{
  const res=await fetch(API+path,{method,credentials:'include',headers:{'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const text=await res.text();
  let data: unknown;
  try { data=text?JSON.parse(text):{}; } catch { throw new Error(`API returned non-JSON (${res.status})`); }
  if(!res.ok)throw new Error((data as {error?:{message?:string}}).error?.message||`Request failed (${res.status})`);
  return data as T;
}
const message=(e:unknown)=>e instanceof Error?e.message:String(e);
const date=(s:string)=>new Date(s).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'});
const day=()=>new Date(Date.now()+21600000).toISOString().slice(0,10);
const taka=(n:number)=>'৳'+n.toLocaleString('en-BD');
const dt=(s:string)=>new Date(+new Date(s)+21600000).toISOString().slice(0,16);
const iso=(s:string)=>new Date(s+':00+06:00').toISOString();
type User={id:string;name:string;role:'traveller'|'operator'|'admin'};
type Port={_id:string;name:string;code:string};
type Boat={_id:string;name:string;type:string;capacity:number;operatorId?:{companyName:string}};
type Route={_id:string;fromPort:Port;toPort:Port;distanceKm:number;usualDurationMin:number;routeId:string};
type Trip={_id:string;vesselId:Boat|null;routeId:Route;operatorId?:{companyName:string};departureTime:string;arrivalTime:string;pricePerSeat:number;totalSeats:number;available:number;status:string};
type Ticket={seat:string;ticketNo:string};
type Booking={_id:string;tripId:Trip;seats:string[];subtotal:number;serviceFee:number;guaranteeFee:number;total:number;status:string;expiresAt:string;tickets:Ticket[];refundNote?:string;refundRef?:string;riskScore?:number;paymentMode?:string;paymentUrl?:string};
type Dashboard={boats:Boat[];routes:Route[];trips:Trip[];ports:Port[]};
type SeatMap={trip:Trip;seats:{label:string;available:boolean}[]};
const routeName=(r:Route|undefined)=>r?.fromPort?.name&&r?.toPort?.name?r.fromPort.name+' → '+r.toPort.name:r?.routeId||'Route';
function Btn({children,onClick,type='button',disabled=false,tone='teal'}:{children:ReactNode;onClick?:()=>void;type?:'button'|'submit';disabled?:boolean;tone?:string}){
  return <button type={type} onClick={onClick} disabled={disabled} className={'pixel-btn btn '+tone}>{children}</button>;
}
function Panel({children,title}:{children:ReactNode;title?:string}){return <section className="pixel-panel panel">{title&&<h2>{title}</h2>}{children}</section>}
function Field({label,children}:{label:string;children:ReactNode}){return <label className="field"><span>{label}</span>{children}</label>}
function Ports({ports,value,onChange}:{ports:Port[];value:string;onChange:(v:string)=>void}){return <select required value={value} onChange={e=>onChange(e.target.value)}><option value="">Choose port</option>{ports.map(p=><option key={p._id} value={p._id}>{p.name}</option>)}</select>}
function Auth({onLogin}:{onLogin:(u:User)=>void}){
  const [reg,setReg]=useState(false),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setErr('');const form=Object.fromEntries(new FormData(e.currentTarget));
    try{if(reg)await request('/auth/register','POST',form);onLogin(await request<User>('/auth/login','POST',{email:form.email,password:form.password}));}catch(e){setErr(message(e));}finally{setBusy(false);}
  }
  return <div className="narrow"><Panel title={reg?'CREATE ACCOUNT':'SIGN IN'}><form onSubmit={submit} className="stack">{reg&&<Field label="Name"><input name="name" required minLength={2}/></Field>}<Field label="Email"><input name="email" type="email" required/></Field><Field label="Password"><input name="password" type="password" required minLength={reg?8:1}/></Field>{reg&&<Field label="Account type"><select name="role"><option value="traveller">Traveller</option><option value="operator">Boat operator</option></select></Field>}{err&&<p className="error">{err}</p>}<Btn disabled={busy} type="submit">{busy?'PLEASE WAIT':reg?'REGISTER':'SIGN IN'}</Btn><button className="link" type="button" onClick={()=>setReg(!reg)}>{reg?'Already registered? Sign in':'Create a traveller or operator account'}</button></form></Panel></div>
}
function Search({user,onAuth,onBookings,limit,mode}:{user:User|null;onAuth:()=>void;onBookings:()=>void;limit:number;mode:string}){
  const [ports,setPorts]=useState<Port[]>([]),[from,setFrom]=useState(''),[to,setTo]=useState(''),[travel,setTravel]=useState(day()),[trips,setTrips]=useState<Trip[]>([]),[searched,setSearched]=useState(false),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
  const [map,setMap]=useState<SeatMap|null>(null),[selected,setSelected]=useState<string[]>([]),[hold,setHold]=useState<Booking|null>(null),[clock,setClock]=useState(Date.now()),[phone,setPhone]=useState('');
  useEffect(()=>{request<Port[]>('/ports').then(setPorts).catch(e=>setErr(message(e)));},[]);
  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer);},[]);
  const remaining=hold?Math.max(0,Math.ceil((+new Date(hold.expiresAt)-clock)/1000)):0;
  async function search(e:FormEvent){e.preventDefault();setErr('');setBusy(true);setSearched(false);setMap(null);setHold(null);try{if(from===to)throw new Error('Choose different ports');setTrips(await request<Trip[]>('/search?'+new URLSearchParams({from,to,date:travel})));setSearched(true);}catch(e){setErr(message(e));}finally{setBusy(false);}}
  async function openTrip(t:Trip){setBusy(true);setErr('');try{setMap(await request<SeatMap>('/trips/'+t._id+'/seats'));setSelected([]);setHold(null);}catch(e){setErr(message(e));}finally{setBusy(false);}}
  async function reserve(){if(!user){onAuth();return;}if(user.role!=='traveller'){setErr('Sign in as a traveller to book.');return;}setBusy(true);setErr('');try{setHold(await request<Booking>('/holds','POST',{tripId:map!.trip._id,seats:selected}));setClock(Date.now());}catch(e){setErr(message(e));setMap(await request<SeatMap>('/trips/'+map!.trip._id+'/seats').catch(()=>null));setSelected([]);}finally{setBusy(false);}}
  async function release(){setBusy(true);try{if(hold&&remaining>0)await request('/holds/'+hold._id,'DELETE');setHold(null);if(map)await openTrip(map.trip);}catch(e){setErr(message(e));}finally{setBusy(false);}}
  async function pay(e:FormEvent){e.preventDefault();setBusy(true);setErr('');try{const p=await request<{paymentUrl:string}>('/bookings/'+hold!._id+'/checkout','POST',{phone});window.location.assign(p.paymentUrl);}catch(e){setErr(message(e));}finally{setBusy(false);}}
  const subtotal=map?selected.length*map.trip.pricePerSeat:0,service=Math.round(subtotal*.025),guarantee=selected.length*20;
  return <><header className="hero"><div className="eyebrow">MODULE 2 / TICKET MACHINE</div><h1>BOOK YOUR TRIP</h1><p>Find your launch, pick your seats, and travel with the storm guarantee.</p></header>
  <Panel title="FIND DEPARTURES"><form className="searchbar" onSubmit={search}><Field label="From"><Ports ports={ports} value={from} onChange={setFrom}/></Field><Field label="To"><Ports ports={ports} value={to} onChange={setTo}/></Field><Field label="Travel date (Bangladesh)"><input type="date" min={day()} value={travel} onChange={e=>setTravel(e.target.value)} required/></Field><Btn type="submit" disabled={busy||!!hold}>SEARCH</Btn></form></Panel>
  {err&&<p role="alert" className="error">{err}</p>}
  {searched&&<div className="stack"><h2>AVAILABLE DEPARTURES</h2>{!trips.length&&<Panel>No scheduled trips on this date.</Panel>}{trips.map(t=><Panel key={t._id}><div className="triprow"><div><strong>{t.vesselId?.name}</strong><p>{date(t.departureTime)} — {date(t.arrivalTime)}</p><small>{t.totalSeats} seats · {t.available} available · {t.vesselId?.type}</small></div><h3>{taka(t.pricePerSeat)} / seat</h3><Btn disabled={!t.available||busy||!!hold} onClick={()=>openTrip(t)}>PICK SEATS</Btn></div></Panel>)}</div>}
  {map&&<div className="booking-layout"><div className="stack"><Panel title="YOUR TRIP"><h3>{map.trip.vesselId?.name}</h3><p>{ports.find(p=>p._id===from)?.name} → {ports.find(p=>p._id===to)?.name}</p><p>{date(map.trip.departureTime)}</p></Panel><div className="guarantee"><h2>STORM GUARANTEE</h2><p>If the risk exceeds {limit} before departure, we move your trip to another date for free or refund you.</p></div><p className="muted">Forecast advice only. Follow official BMD warnings.</p></div>
  <div className="machine"><div className="machine-top">TICKETS</div><div className="lights">{['#FFD93D','#A78BFA','#4DA3FF','#FF4D8D','#2DE2C8'].map(c=><i key={c} style={{background:c}}/>)}</div><div className="machine-screen"><b>MEGHTORI FERRY</b><p>{hold?'SEATS HELD':'SELECT SEATS'}</p><p>{selected.join(' ')||'--'}</p><p>{taka(hold?.total??subtotal+service+guarantee)}</p>{hold&&<p className="yellow">HOLD: {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</p>}</div><div className="machine-controls"><span>■ ▪ ■</span><Btn tone="pink" onClick={reserve} disabled={!selected.length||busy||!!hold}>HOLD</Btn></div><div className="slot"/></div>
  <div className="stack"><Panel title="PICK SEATS"><p className="muted">Available · Held/booked (grey) · Selected (pink)</p><div className="seats">{map.seats.map(s=><button key={s.label} aria-label={'Seat '+s.label} aria-pressed={selected.includes(s.label)} className={'seat '+(selected.includes(s.label)?'selected':s.available?'free':'unavailable')} disabled={!s.available||!!hold} onClick={()=>setSelected(prev=>prev.includes(s.label)?prev.filter(x=>x!==s.label):prev.length<10?[...prev,s.label]:prev)}>{s.label}</button>)}</div></Panel><Panel title="FARE SUMMARY"><div className="bill"><span>{selected.length} tickets</span><b>{taka(hold?.subtotal??subtotal)}</b><span>Service fee (2.5%)</span><b>{taka(hold?.serviceFee??service)}</b><span>Storm guarantee</span><b>{taka(hold?.guaranteeFee??guarantee)}</b><strong>TOTAL</strong><strong>{taka(hold?.total??subtotal+service+guarantee)}</strong></div>{hold&&<form className="stack" onSubmit={pay}><Field label="Mobile number"><input value={phone} onChange={e=>setPhone(e.target.value)} required pattern="01[0-9]{9}" placeholder="01XXXXXXXXX"/></Field><Btn tone="pink" type="submit" disabled={!remaining||busy}>{mode==='demo'?'DEMO CHECKOUT':'PAY VIA SSLCOMMERZ'}</Btn><Btn disabled={busy} tone="yellow" onClick={release}>{remaining?'RELEASE HOLD':'CHOOSE AGAIN'}</Btn></form>}{!hold&&<p className="muted">Hold your selection for 10 minutes to proceed.</p>}</Panel></div></div>}
  {user?.role==='traveller'&&<button className="link" onClick={onBookings}>View my bookings →</button>}</>
}
function Bookings({payment, demoId}:{payment:string|null;demoId:string|null}){
  const [rows,setRows]=useState<Booking[]>([]),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
  const load=()=>request<Booking[]>('/bookings').then(setRows).catch(e=>setErr(message(e)));
  useEffect(()=>{void load();const t=setInterval(load,30000);return()=>clearInterval(t);},[]);
  async function demoPay(){setBusy(true);try{await request('/bookings/'+demoId+'/demo-pay','POST');window.location.replace('/team-modules?view=bookings&payment=demo');}catch(e){setErr(message(e));}finally{setBusy(false);}}
  return <><header className="hero"><div className="eyebrow">MODULE 2 / PASSENGER</div><h1>MY BOOKINGS</h1><p>Tickets, payment status and storm guarantee updates.</p></header>
  {demoId&&<Panel title="SIMULATED CHECKOUT"><p>This is a classroom demo, not an SSLCommerz transaction. No money is charged.</p><Btn disabled={busy} onClick={demoPay}>CONFIRM DEMO PAYMENT</Btn></Panel>}
  {payment&&<Panel>{payment==='success'?'Gateway payment verified. Your ticket or refund status is shown below.':payment==='demo'?'Demo payment recorded.': 'Payment did not complete. Unpaid seats are released when the hold expires.'}</Panel>}
  {err&&<p className="error">{err}</p>}<Btn onClick={load}>REFRESH</Btn>
  {!rows.length&&<Panel>No bookings yet.</Panel>}
  {rows.map(b=><Panel key={b._id}><div className="triprow"><div><h3>{routeName(b.tripId?.routeId)}</h3><p>{b.tripId?.departureTime?date(b.tripId.departureTime):'Unavailable'} · {b.tripId?.vesselId?.name||'Boat removed'}</p><p>Seats {b.seats.join(', ')} · {taka(b.total)} {b.paymentMode==='demo'?' · DEMO':''}</p></div><span className={'status '+b.status}>{b.status.replaceAll('_',' ').toUpperCase()}</span></div>{b.riskScore!==undefined&&<p>Storm guarantee triggered: score {b.riskScore}/100. {b.status==='rescheduled'?'Moved to a new date at no extra cost.':''}</p>}{b.refundNote&&<p>{b.refundNote}{b.refundRef?' · Refund ref '+b.refundRef:''}</p>}{b.status==='pending_payment'&&b.paymentUrl&&<a className="link" href={b.paymentUrl}>Resume payment</a>}
  {['confirmed','rescheduled'].includes(b.status)&&b.tickets.map(t=><div className="ticket" key={t.ticketNo}><div><div className="eyebrow">MEGHTORI FERRY TICKET</div><h2>{routeName(b.tripId.routeId)}</h2><p>Boarding: {date(new Date(+new Date(b.tripId.departureTime)-45*60000).toISOString())}</p><p>Departure: {date(b.tripId.departureTime)}</p><p>Arrival: {date(b.tripId.arrivalTime)}</p><p>Boat: {b.tripId.vesselId?.name} · Seat: {t.seat}</p><span className="guarantee">STORM GUARANTEE ON</span><button className="print-link" onClick={()=>window.print()}>Print ticket</button></div><div className="qr"><img alt={'Ticket QR '+t.ticketNo} src={API+'/bookings/'+b._id+'/tickets/'+t.ticketNo+'/qr'}/><b>{t.ticketNo}</b><a href={API+'/bookings/'+b._id+'/tickets/'+t.ticketNo+'/qr'} download={t.ticketNo+'.png'}>Download QR</a></div></div>)}</Panel>)}</>
}
type Kind='boats'|'routes'|'trips';
type Edit={kind:Kind;id?:string;values:Record<string,string|number>};
function Manager({user}:{user:User}){
  const [data,setData]=useState<Dashboard|null>(null),[kind,setKind]=useState<Kind>('boats'),[edit,setEdit]=useState<Edit|null>(null),[err,setErr]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const admin=user.role==='admin';
  const load=()=>request<Dashboard>('/operator/dashboard').then(setData).catch(e=>setErr(message(e)));
  useEffect(()=>{void load();},[]);
  const create=()=>setEdit({kind,values:kind==='boats'?{name:'',type:'launch',capacity:20}:kind==='routes'?{fromPort:'',toPort:'',distanceKm:30,usualDurationMin:150}:{vesselId:'',routeId:'',departureTime:'',arrivalTime:'',pricePerSeat:1200,totalSeats:20}});
  function editRow(k:Kind,row:Boat|Route|Trip){
    let values:Record<string,string|number>;
    if(k==='boats'){const t=row as Boat;values={name:t.name,type:t.type,capacity:t.capacity};}
    else if(k==='routes'){const t=row as Route;values={fromPort:t.fromPort._id,toPort:t.toPort._id,distanceKm:t.distanceKm,usualDurationMin:t.usualDurationMin};}
    else{const t=row as Trip;values={vesselId:t.vesselId?._id||'',routeId:t.routeId._id,departureTime:dt(t.departureTime),arrivalTime:dt(t.arrivalTime),pricePerSeat:t.pricePerSeat,totalSeats:t.totalSeats};}
    setEdit({kind:k,id:row._id,values});
  }
  const change=(key:string,value:string|number)=>setEdit(prev=>prev?{...prev,values:{...prev.values,[key]:value}}:null);
  async function save(e:FormEvent){e.preventDefault();if(!edit)return;setBusy(true);setErr('');setNotice('');try{const body={...edit.values};if(edit.kind==='trips'){body.departureTime=iso(String(body.departureTime));body.arrivalTime=iso(String(body.arrivalTime));}await request('/operator/'+edit.kind+(edit.id?'/'+edit.id:''),edit.id?'PUT':'POST',body);setNotice('Saved successfully');setEdit(null);await load();}catch(e){setErr(message(e));}finally{setBusy(false);}}
  async function remove(k:Kind,id:string){if(!window.confirm(admin?'Remove this boat listing and cancel future departures?':'Remove this listing?'))return;setBusy(true);setErr('');setNotice('');try{await request('/operator/'+k+'/'+id,'DELETE');setNotice('Listing removed');await load();}catch(e){setErr(message(e));}finally{setBusy(false);}}
  async function storm(){setBusy(true);setErr('');try{const result=await request<{checked:number;affected:number;running?:boolean}>('/admin/storm-check','POST');setNotice(result.running?'Storm check already running.':`Checked ${result.checked} bookings; ${result.affected} affected.`);}catch(e){setErr(message(e));}finally{setBusy(false);}}
  if(!data)return <Panel>{err||'Loading fleet…'}</Panel>;
  const input=(key:string,label:string,type='text',min?:number)=><Field label={label}><input required type={type} min={min} value={edit?.values[key]??''} onChange={e=>change(key,e.target.value)}/></Field>;
  const select=(key:string,label:string,options:{value:string;label:string}[])=><Field label={label}><select required value={edit?.values[key]??''} onChange={e=>change(key,e.target.value)}><option value="">Choose</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>;
  return <><header className="hero"><div className="eyebrow">MODULE 1 / {admin?'ADMIN MODERATION':'OPERATOR CONSOLE'}</div><h1>{admin?'FLEET MODERATION':'MANAGE YOUR FLEET'}</h1><p>{admin?'Review every operator’s boats and remove rule-breaking listings.':'Manage boats, routes, schedules, capacity and ticket prices.'}</p></header>
  <div className="metrics">{[['BOATS',data.boats.length],['ROUTES',data.routes.length],['SCHEDULES',data.trips.length]].map(([l,n])=><Panel key={l}><div className="muted">{l}</div><div className="metric">{n}</div></Panel>)}</div>
  <div className="toolbar">{(['boats','routes','trips'] as Kind[]).map(k=><Btn key={k} tone={kind===k?'teal':'mutedbtn'} onClick={()=>{setKind(k);setEdit(null);}}>{k==='trips'?'SCHEDULES':k.toUpperCase()}</Btn>)}{!admin&&<Btn tone="pink" onClick={create}>+ ADD {kind==='trips'?'SCHEDULE':kind.slice(0,-1).toUpperCase()}</Btn>}{admin&&<Btn tone="yellow" disabled={busy} onClick={storm}>CHECK STORMS NOW</Btn>}</div>
  {err&&<p className="error" role="alert">{err}</p>}{notice&&<p className="notice">{notice}</p>}
  {edit&&<Panel title={(edit.id?'EDIT ':'NEW ')+(edit.kind==='trips'?'SCHEDULE':edit.kind.slice(0,-1).toUpperCase())}><form onSubmit={save} className="formgrid">
  {edit.kind==='boats'&&<>{input('name','Boat name')}{select('type','Boat type',['launch','ferry','speedboat'].map(x=>({value:x,label:x})))}{input('capacity','Seat capacity','number',1)}</>}
  {edit.kind==='routes'&&<>{select('fromPort','Departure port',data.ports.map(p=>({value:p._id,label:p.name})))}{select('toPort','Destination port',data.ports.map(p=>({value:p._id,label:p.name})))}{input('distanceKm','Distance (km)','number',1)}{input('usualDurationMin','Duration (minutes)','number',1)}</>}
  {edit.kind==='trips'&&<>{select('vesselId','Boat',data.boats.map(b=>({value:b._id,label:b.name+' ('+b.capacity+' seats)'})))}{select('routeId','Route',data.routes.map(r=>({value:r._id,label:routeName(r)})))}{input('departureTime','Departure (Bangladesh time)','datetime-local')}{input('arrivalTime','Arrival (Bangladesh time)','datetime-local')}{input('totalSeats','Seat capacity','number',1)}{input('pricePerSeat','Ticket price (BDT)','number',10)}</>}
  <div className="toolbar"><Btn disabled={busy} type="submit">SAVE</Btn><Btn tone="mutedbtn" onClick={()=>setEdit(null)}>CANCEL</Btn></div></form></Panel>}
  <Panel title={kind==='trips'?'SCHEDULES':kind.toUpperCase()}>{!data[kind].length&&<p>No listings yet.</p>}<div className="tablewrap"><table><thead><tr>{(kind==='boats'?['Boat','Type','Capacity',...(admin?['Operator']:[])]:kind==='routes'?['Route','Distance','Duration']:['Boat / route','Departure / arrival','Seats','Price']).map(h=><th key={h}>{h}</th>)}{(!admin||kind==='boats')&&<th>Actions</th>}</tr></thead><tbody>
  {kind==='boats'&&data.boats.map(b=><tr key={b._id}><td>{b.name}</td><td>{b.type}</td><td>{b.capacity}</td>{admin&&<td>{b.operatorId?.companyName}</td>}<td><div className="actions">{!admin&&<Btn disabled={busy} onClick={()=>editRow('boats',b)}>EDIT</Btn>}<Btn tone="pink" disabled={busy} onClick={()=>remove('boats',b._id)}>REMOVE</Btn></div></td></tr>)}
  {kind==='routes'&&data.routes.map(r=><tr key={r._id}><td>{routeName(r)}</td><td>{r.distanceKm} km</td><td>{r.usualDurationMin} min</td>{!admin&&<td><div className="actions"><Btn onClick={()=>editRow('routes',r)}>EDIT</Btn><Btn tone="pink" onClick={()=>remove('routes',r._id)}>DELETE</Btn></div></td>}</tr>)}
  {kind==='trips'&&data.trips.map(t=><tr key={t._id}><td>{t.vesselId?.name||'Removed boat'}<br/>{routeName(t.routeId)}</td><td>{date(t.departureTime)}<br/>{date(t.arrivalTime)}</td><td>{t.totalSeats}</td><td>{taka(t.pricePerSeat)}</td>{!admin&&<td><div className="actions"><Btn onClick={()=>editRow('trips',t)}>EDIT</Btn><Btn tone="pink" onClick={()=>remove('trips',t._id)}>DELETE</Btn></div></td>}</tr>)}
  </tbody></table></div></Panel></>
}
export function TeamModulesPage(){
  const params=new URLSearchParams(location.search);
  const [user,setUser]=useState<User|null>(null),[view,setView]=useState(params.has('demo')||params.get('view')==='bookings'?'bookings':'search'),[loading,setLoading]=useState(true),[limit,setLimit]=useState(75),[mode,setMode]=useState('sandbox'),[serverErr,setServerErr]=useState('');
  useEffect(()=>{request<User>('/auth/me').then(setUser).catch(()=>{}).finally(()=>setLoading(false));request<{riskLimit:number;paymentMode:string}>('/health').then(h=>{setLimit(h.riskLimit);setMode(h.paymentMode);}).catch(e=>setServerErr(message(e)));},[]);
  function login(u:User){setUser(u);setView(u.role==='traveller'?(params.has('demo')||params.get('view')==='bookings'?'bookings':'search'):'manager');}
  async function logout(){try{await request('/auth/logout','POST');setUser(null);setView('search');}catch(e){setServerErr(message(e));}}
  return <div className="team-modules"><nav><a className="brand" href="/"><span aria-hidden="true">◆</span> MEGHTORI</a><div className="navlinks"><button className={view==='search'?'active':''} onClick={()=>setView('search')}>Book trip</button>{user?.role==='traveller'&&<button className={view==='bookings'?'active':''} onClick={()=>setView('bookings')}>My bookings</button>}{user&&user.role!=='traveller'&&<button className={view==='manager'?'active':''} onClick={()=>setView('manager')}>{user.role==='admin'?'Admin':'Operator'}</button>}<a href="/plan">Risk planner</a><a href="/map">Storm map</a></div><div className="account">{user?<><small>{user.name} / {user.role}</small><Btn tone="pink" onClick={logout}>LOG OUT</Btn></>:<Btn onClick={()=>setView('auth')}>SIGN IN</Btn>}</div></nav><main>
  {mode==='demo'&&<p className="demo-banner">CLASSROOM DEMO MODE — no actual payments are made</p>}{serverErr&&<p className="error">{serverErr}</p>}
  {loading?<p>Loading…</p>:view==='auth'||(view==='bookings'&&!user)?<Auth onLogin={login}/>:view==='manager'&&user&&user.role!=='traveller'?<Manager user={user}/>:view==='bookings'&&user?.role==='traveller'?<Bookings payment={params.get('payment')} demoId={params.get('demo')}/>:<Search user={user} onAuth={()=>setView('auth')} onBookings={()=>setView('bookings')} limit={limit} mode={mode}/>}
  </main><footer>MEGHTORI / Team Modules</footer></div>
}
