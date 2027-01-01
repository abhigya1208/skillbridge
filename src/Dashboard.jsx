import React, { useEffect, useRef, useState } from 'react';
import { api, authenticate } from './api';
import { Field, Icon, JobCard, Message, PortalHeading } from './ui';
import { Candidate } from './Candidate';
import { Vacancies } from './Vacancies';
import { Applications, Resumes } from './Records';
import { Verification, PasswordForm } from './Verification';
import { VerifiedBadge } from './Trust';
import { Screening } from './Screening.jsx';

const studentFields = [['college','College',150],['course','Course'],['branch','Branch'],['graduationYear','Graduation year',4],['phone','Phone number',30],['skills','Skills',400]];
const employerFields = [['company','Company name'],['mobile','Mobile number',13],['address','Business address',300],['designation','Designation'],['industry','Industry'],['location','Location'],['website','Company website',240]];

function Profile({ data, employer, refresh, rename, login }) {
  const [form,setForm] = useState(data.profile);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const fields = [['name','Full name'],['email','Email address'],...(employer ? employerFields : studentFields)];

  async function save(event) {
    event.preventDefault();
    if (employer &&
        fields.some(([key])=>(form[key]||'')!==(data.profile[key]||'')) &&
        !window.confirm('Changing your verified details signs you out and hides your listings until a new review. Continue?')) return;
    setBusy(true);
    setError('');
    try {
      const result = await api('/profile',{method:'PUT',body:form});
      if (employer && result.verificationStatus!=='VERIFIED') {
        await authenticate('logout');
        login('EMPLOYER','Profile saved. Log in to submit documents for a new review.');
        return;
      }
      setForm(result);
      rename(result.name);
      setMessage('Profile updated.');
      await refresh();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <form className="panel form-panel" onSubmit={save}>
    <h2>{employer ? 'Personal and company details' : 'Personal and academic details'}</h2>
    {employer && data.verification.status==='VERIFIED' && <div className="company-badge">{data.profile.company} <VerifiedBadge/></div>}
    <div className="field-grid">{fields.map(([key,label,max=100]) => <Field key={key} label={label}>
      <input name={key} value={form[key] || ''} maxLength={max} readOnly={key==='email'}
        required={key==='name'||key==='company'||(['mobile','address'].includes(key) && !!data.profile[key])}
        pattern={key==='graduationYear' ? '[0-9]{4}' : key==='mobile' ? '([+]91)?[6-9][0-9]{9}' : undefined}
        onChange={e=>{ setForm({...form,[key]:e.target.value}); setMessage(''); }}/>
    </Field>)}</div>
    <Message error={error} success={message}/>
    <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
  </form>;
}

function Overview({ data, employer, jobs, setTab }) {
  const {profile,applications,resumes} = data;
  const count = employer ? data.jobs.filter(j=>j.status==='OPEN').length : jobs.length;
  const links = [
    ['briefcase',(employer ? 'Open ' : 'Available ') + (count===1 ? 'vacancy' : 'vacancies'),count,'Vacancies'],
    ['people',(applications.length===1 ? 'Application' : 'Applications') + (employer ? ' received' : ' sent'),applications.length,employer ? 'Applicants' : 'My applications'],
    ['file',(employer ? 'Direct upload' : 'Saved resume') + (resumes.length===1 ? '' : 's'),resumes.length,employer ? 'Resumes' : 'My resumes'],
  ];
  return <>
    <div className="overview-links">{links.map(([icon,title,value,target]) => <button className="panel" key={title} onClick={()=>setTab(target)}>
      <span className="summary-icon"><Icon name={icon} size={21}/></span>
      <span><strong>{value}</strong>{title}</span><Icon name="arrow"/>
    </button>)}</div>
    <div className="portal-grid">
      <section className="panel form-panel">
        <h2>Recent applications</h2>
        {!applications.length && <p className="muted">{employer ? 'Applications to your vacancies will appear here.' : 'Apply to a vacancy to start tracking your applications here.'}</p>}
        <div className="compact-list">{applications.slice(0,4).map(a=><div className="inbox-row" key={a.id}>
          <div className="record-details"><strong>{employer ? a.name : a.jobTitle}</strong><span>{employer ? a.jobTitle : a.company}</span></div>
          <span className="count-label">{a.status}</span>
        </div>)}</div>
        <button className="primary-button" onClick={()=>setTab(applications.length ? (employer ? 'Applicants' : 'My applications') : 'Vacancies')}>
          {applications.length ? 'View applications' : employer ? 'Publish a vacancy' : 'Browse vacancies'} <Icon name="arrow" size={17}/>
        </button>
      </section>
      <aside className="panel summary-panel">
        <div className="summary-icon"><Icon name="user" size={21}/></div><h2>{profile.name}</h2>
        <p className="muted">{profile.email}</p>
        <p className="summary-company">{employer ? profile.company : profile.college}</p>
        <button className="download-link" onClick={()=>setTab('My profile')}>Edit profile</button>
      </aside>
    </div>
  </>;
}

export function Dashboard({ employer, user, login, initialJob, jobs, loadJobs, rename }) {
  const role = employer ? 'EMPLOYER' : 'STUDENT';
  const allowed = user?.role===role;
  const [tab,setTab] = useState(!employer && (initialJob || !allowed) ? 'Resume analysis' : 'Overview');
  const request = useRef(0);
  const [data,setData] = useState(null);
  const [error,setError] = useState('');
  const tabs = employer ? ['Overview','Vacancies','Applicants','Resumes','Screening','Verification','My profile']
    : ['Overview','Vacancies','My applications','My resumes','Resume analysis','My profile'];

  async function load() {
    const verification=employer ? await api('/employer/verification') : null;
    const base = employer ? '/employer' : '/student';
    const [profile,applications,resumes,owned] = await Promise.all([
      api('/profile'),api(base+'/applications'),api(base+'/resumes'),employer ? api('/employer/jobs') : [],
    ]);
    return {profile,applications,resumes,jobs:owned,verification};
  }

  async function refresh() {
    const id = ++request.current;
    setError('');
    try {
      const result = await load();
      if (id===request.current) setData(result);
    } catch (err) {
      if (id===request.current) { setError(err.message); if (employer) setData(null); }
    }
  }

  useEffect(()=>{
    if (allowed) refresh();
    const check=()=>{ if (allowed && employer) refresh(); };
    window.addEventListener('focus',check);
    return ()=>{ request.current++; window.removeEventListener('focus',check); };
  },[allowed,user?.id]);

  function selectTab(label) {
    setTab(label);
    if (['Applicants','Resumes','Screening','My applications','Overview','Vacancies','Verification'].includes(label)) refresh();
    if (!employer && ['Overview','Vacancies','Resume analysis'].includes(label)) loadJobs();
  }

  if (!allowed && (employer || user)) return <main className="page-width portal">
    <PortalHeading title={employer ? 'Employer portal' : 'Candidate portal'}>
      {employer ? 'Publish opportunities and manage applications with an employer account.' : 'Use a student account to manage resumes and submit applications.'}
    </PortalHeading>
    {user ? <a className="primary-button" href={user.role==='ADMIN' ? '#/admin' : employer ? '#/candidate' : '#/employer'}>Return to my dashboard <Icon name="arrow"/></a> :
      <button className="primary-button" onClick={()=>login(role)}>Login / Sign Up <Icon name="arrow"/></button>}
  </main>;

  const props = { data, employer, refresh };
  return <main className="page-width portal">
    <PortalHeading title={allowed ? (employer ? 'Employer dashboard' : 'Student dashboard') : 'Candidate portal'}>
      {allowed ? 'Welcome, ' + user.name + '.' : 'Choose a vacancy or add an external job description to prepare your CV for analysis.'}
    </PortalHeading>
    {allowed && <div className="portal-tabs">{tabs.map(label=>
      <button key={label} className={tab===label ? 'active' : ''} aria-pressed={tab===label}
        onClick={()=>selectTab(label)}>{label}</button>)}</div>}
    {error && <p className="notice error" role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    {allowed && !data && !error && <p className="muted" role="status">Loading dashboard…</p>}
    {tab==='Resume analysis' && <Candidate {...{jobs,initialJob,user,login,data,refresh}}/>}
    {data && <>
      {employer && tab==='Verification' && <Verification {...props} selectTab={selectTab}/>}
      {tab==='Overview' && <Overview {...props} jobs={jobs} setTab={selectTab}/>}
      {tab==='Vacancies' && (employer ? <Vacancies {...props}/> : <div className="job-grid">
        {!jobs.length && <p className="empty-state">No vacancies are open right now.</p>}
        {jobs.map((job,index)=><JobCard key={job.id} job={job} index={index} user={user} login={login} onApply={()=>setTab('Resume analysis')}/>)}
      </div>)}
      {['Applicants','My applications'].includes(tab) && <Applications {...props}/>}
      {['Resumes','My resumes'].includes(tab) && <Resumes {...props}/>}
      {employer && tab==='Screening' && <Screening {...props}/>}
      {employer && tab==='My profile' && <PasswordForm login={login}/>}
      {tab==='My profile' && <Profile {...props} rename={rename} login={login}/>}
    </>}
  </main>;
}
