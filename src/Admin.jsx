import React, { useEffect, useRef, useState } from 'react';
import { api, authenticate } from './api';
import { Field, Icon, Message } from './ui';
import { ProofDownload, Status, statusText } from './Trust';
import brand from './brand.svg';

const sections = {
  dashboard:'Dashboard', employers:'Employers', verifications:'Verification Requests',
  students:'Students', jobs:'Job Vacancies', reports:'Reports',
};
const categories={FAKE_JOB:'Fake vacancy',SUSPICIOUS_EMPLOYER:'Suspicious employer',FEES:'Recruitment fees',MISLEADING:'Misleading description',OTHER:'Other suspicious activity'};
const proofTypes={MASKED_AADHAAR:'Masked Aadhaar',PAN:'PAN',UDYAM:'Udyam registration',REGISTRATION:'Registration certificate',GST:'GST registration',SHOP:'Shop and Establishment registration',TRADE:'Trade licence',PARTNERSHIP:'Partnership deed',OTHER:'Other'};
const date=value=>new Date(value).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});

function Brand() {
  return <a className="brand" href="#/" aria-label="SkillBridge AI home">
    <img className="brand-mark" src={brand} alt=""/><span>SkillBridge <b>AI</b></span>
  </a>;
}

export function Admin({ user, logout }) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function signIn(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try { await authenticate('admin/login',Object.fromEntries(new FormData(event.currentTarget))); }
    catch(err) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (user?.role==='ADMIN') return <AdminConsole logout={logout}/>;
  return <main className="admin-access page-width">
    <section className="panel form-panel">
      <Brand/>
      <h1>Admin portal</h1>
      {user ? <p className="muted">Your account does not have administrator access.</p> : <>
        <p className="muted">Sign in with your project team account.</p>
        <form className="field-stack" onSubmit={signIn}>
          <Field label="Admin email"><input type="email" name="email" autoComplete="username" required maxLength={200}/></Field>
          <Field label="Password"><input type="password" name="password" autoComplete="current-password" maxLength={72} required/></Field>
          <Message error={error}/>
          <button className="primary-button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </>}
      <a className="back-link" href="#/">Return to website</a>
    </section>
  </main>;
}

function AdminConsole({ logout }) {
  const [section,setSection]=useState('dashboard');
  return <main className="admin-layout page-width">
    <aside className="panel admin-sidebar">
      <Brand/>
      <span className="eyebrow">Admin portal</span>
      <nav aria-label="Administration">
        {Object.entries(sections).map(([key,label])=><button key={key} aria-current={section===key ? 'page' : undefined}
          onClick={()=>setSection(key)}>{label}</button>)}
        <button className="admin-logout" onClick={logout}>Log out</button>
      </nav>
    </aside>
    <Management key={section} {...{section,setSection}}/>
  </main>;
}

function Management({ section, setSection }) {
  const [data,setData]=useState(null);
  const [search,setSearch]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const request=useRef(null);

  async function load() {
    request.current?.abort();
    const controller=new AbortController();
    request.current=controller;
    setError('');
    try {
      const result=await api('/admin/'+section,{signal:controller.signal});
      if (!controller.signal.aborted) setData(result);
    } catch(err) { if (!controller.signal.aborted) setError(err.message); }
  }
  useEffect(()=>{ load(); return ()=>request.current?.abort(); },[]);
  async function act(path,body,success,confirmText) {
    if (busy || (confirmText && !window.confirm(confirmText))) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await api('/admin/'+path,{method:body ? 'PATCH' : 'DELETE',body});
      setMessage(success);
      await load();
    } catch(err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const rows=Array.isArray(data) ? data.filter(row=>
    [row.name,row.company,row.title,row.email,row.college,row.reporter,row.reporterEmail,categories[row.category]]
      .some(value=>value?.toLowerCase().includes(search.trim().toLowerCase()))) : [];
  return <section className="management">
    <div className="inbox-heading"><h1>{sections[section]}</h1>
      <button className="secondary-button" disabled={busy} onClick={()=>{setMessage('');load();}}>Refresh</button>
    </div>
    <Message error={error} success={message}/>
    {!data && !error && <p role="status" className="muted">Loading…</p>}
    {data && (section==='dashboard' ? <Summary data={data} open={setSection}/> : <>
      <div className="admin-search">
        <Field label="Search"><input type="search" placeholder="Search by name, company or email" value={search} onChange={e=>setSearch(e.target.value)}/></Field>
        <span className="count-label">{rows.length} {rows.length===1 ? 'record' : 'records'}</span>
      </div>
      {section==='verifications' && <p className="muted">Download and review every document before approving. Delete local copies after review. A decision, including a correction request, deletes the server copies.</p>}
      {!rows.length && <p className="empty-state panel">{search ? 'No matching records.' : 'No records to show.'}</p>}
      {rows.map(row=><article className="panel admin-record" key={row.id}>
        <Record {...{section,row,busy,act}}/>
      </article>)}
    </>)}
  </section>;
}

function Summary({ data, open }) {
  const metrics=[
    ['students','Registered students','students'],['employers','Registered employers','employers'],['activeJobs','Active vacancies','jobs'],
    ['verified','Verified employers','employers'],['rejected','Rejected employers','employers'],['suspended','Suspended employers','employers'],
    ['reportedJobs','Reported jobs','reports'],['reportedEmployers','Reported employers','reports'],
  ];
  return <>
    <div className="review-queue">
      {[['verifications','Pending verifications',data.pending],['reports','Pending reports',data.openReports]].map(([key,label,value])=>
        <button key={key} onClick={()=>open(key)}><span>{label}<strong>{value}</strong></span><Icon name="arrow"/></button>)}
    </div>
    <h2>Platform overview</h2>
    <div className="platform-counts">{metrics.map(([key,label,section])=>
      <button className="panel" key={key} onClick={()=>open(section)}><span>{label}</span><strong>{data[key]}</strong></button>)}
    </div>
    <p className="sample-note">Reported totals count distinct jobs and employers across all complaints.</p>
  </>;
}

function Record({ section, row, busy, act }) {
  const [decision,setDecision]=useState('');
  const [reviewed,setReviewed]=useState(false);
  const [reason,setReason]=useState('');
  const accountId=row.employerId || row.id;
  const target=row.company || row.name;
  const suspended=!!row.suspended;
  const accountButton=<button className={'secondary-button'+(suspended ? '' : ' danger')} disabled={busy}
    onClick={()=>act('users/'+accountId+'/status',{suspended:!suspended},suspended ? 'Account restored.' : 'Account suspended.',
      (suspended ? 'Restore access for ' : 'Suspend access immediately for ')+target+'?')}>
    {suspended ? 'Restore' : 'Suspend'} {row.employerId ? 'employer' : 'account'}
  </button>;
  const remove=<button className="secondary-button danger" disabled={busy}
    onClick={()=>act('jobs/'+(row.jobId || row.id),null,'Vacancy removed.','Remove “'+row.title+'”? Existing applications will be retained.')}>Remove vacancy</button>;

  if (section==='verifications') {
    const labels={identity:'Identity proof · '+proofTypes[row.identityType],pan:'PAN card',business:'Business proof · '+proofTypes[row.businessType]};
    const complete=Object.keys(labels).every(kind=>row.documents.some(doc=>doc.kind===kind));
    const correcting=decision==='CORRECTION_REQUESTED';
    return <>
      <div className="record-title"><h2>{row.company}</h2><Status value={row.status}/></div>
      <p>{[row.name,row.email,row.mobile].filter(Boolean).join(' · ')}</p>
      {row.address && <p>{row.address}</p>}
      <p className="muted">{[row.designation,row.location,row.industry,row.website].filter(Boolean).join(' · ')}</p>
      <p className="sample-note">Registered {date(row.registeredAt)} · Consent recorded {date(row.submittedAt)} · Expires {date(row.expiresAt)}</p>
      <div className="proof-links">
        {row.documents.map(doc=><ProofDownload key={doc.id} id={doc.id}
          label={labels[doc.kind] || 'Supporting document '+doc.kind.slice(-1)}/>)}
      </div>
      {row.explanation && <p className="summary-description">{row.explanation}</p>}
      {!complete && <p className="notice error">This earlier request lacks separate mandatory documents. Request a complete set before approval.</p>}
      {decision ? <Field label={correcting ? 'Documents to correct or add' : 'Rejection reason'} hint="Explain what is needed. Omit identity numbers. The employer must resubmit the full set.">
        <textarea rows="3" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500}/></Field> :
        complete && <label className="consent-line"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>
          I reviewed all documents and confirmed that no full Aadhaar number is visible.
          {row.identityType==='MASKED_AADHAAR' && ' I verified the secure QR signature using a UIDAI-approved method.'}
        </label>}
      <div className="actions">
        {decision ? <>
          <button disabled={busy || !reason.trim()} className="primary-button" onClick={()=>act('verifications/'+row.id,
            {status:decision,reason},correcting ? 'Corrections requested.' : 'Request rejected.',
            'Send this feedback and delete the current documents?')}>{correcting ? 'Send request' : 'Confirm rejection'}</button>
          <button disabled={busy} className="secondary-button" onClick={()=>{setDecision('');setReason('');}}>Cancel</button>
        </> : <>
          <button className="primary-button" disabled={busy || !complete || !reviewed} onClick={()=>act('verifications/'+row.id,
            {status:'VERIFIED',reviewed},'Employer verified.','Approve '+row.company+' and delete the submitted documents?')}>Approve</button>
          <button className="secondary-button" disabled={busy} onClick={()=>setDecision('CORRECTION_REQUESTED')}>Request corrections</button>
          <button className="secondary-button danger" disabled={busy} onClick={()=>setDecision('REJECTED')}>Reject</button>
        </>}
      </div>
    </>;
  }

  if (section==='reports') return <>
    <div className="record-title"><h2>{categories[row.category]}</h2><Status value={row.status}/></div>
    <p>{row.target==='EMPLOYER' ? 'Employer report' : 'Job report'} · {row.company} · {row.title}</p>
    <p className="summary-description">{row.details}</p>
    <p className="muted">{row.reporter} · {row.reporterEmail} · {date(row.createdAt)}</p>
    <details><summary>Current vacancy description</summary><p>{row.description}</p></details>
    <div className="actions">
      <Field label="Complaint status"><select value={row.status} disabled={busy} onChange={e=>act('reports/'+row.id,{status:e.target.value},'Complaint updated.')}>
        {['PENDING','RESOLVED','DISMISSED'].map(state=><option value={state} key={state}>{statusText[state]}</option>)}
      </select></Field>
      {row.jobStatus==='DELETED' ? <span>Vacancy removed</span> : remove}{accountButton}
    </div>
  </>;

  if (section==='jobs') return <>
    <div className="record-title"><h2>{row.title}</h2><span className="count-label">
      {row.status==='CLOSED' ? 'Closed' : suspended || row.verificationStatus!=='VERIFIED' || row.profileCompany!==row.company ? 'Hidden' : 'Open'}
    </span></div>
    <p>{row.company} · {row.location}</p>
    <p className="muted">{row.email}</p>
    <p className="summary-description">{row.description}</p>
    <p>{row.skills}</p>
    <div className="actions">{remove}</div>
  </>;

  return <>
    <div className="record-title"><h2>{target}</h2>
      {suspended ? <Status value="SUSPENDED"/> : row.company ? <Status value={row.verificationStatus}/> : <span className="count-label">Active</span>}
    </div>
    <p>{row.company && row.name+' · '}{row.email}</p>
    {row.company && <p className="muted">{[row.mobile,row.address,'Registered '+date(row.registeredAt)].filter(Boolean).join(' · ')}</p>}
    <p className="muted">{[row.designation,row.industry,row.location,row.website,row.college,row.course].filter(Boolean).join(' · ')}</p>
    <div className="actions">{accountButton}</div>
  </>;
}
