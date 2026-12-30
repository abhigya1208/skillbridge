import React, { useEffect, useId, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const icons = {
  arrow: <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
  down: <><path d="M12 4v15"/><path d="m6 13 6 6 6-6"/></>,
  pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18M10 13v2h4v-2"/></>,
  user: <><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/></>,
  student: <path d="m2 9 10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  upload: <><path d="M12 16V4m-5 5 5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></>,
  file: <><path d="M6 3h8l5 5v13H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v6h5M8 13h7M8 17h7"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/></>,
};

function Icon({ name, size = 18 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>;
}

function BrandMark() {
  return <svg className="brand-mark" viewBox="0 0 40 40" aria-hidden="true">
    <rect width="40" height="40" rx="11" fill="currentColor"/>
    <g fill="none" stroke="#f7f5e9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 24h28M9 23c2-8 6-12 11-12s9 4 11 12M12 23c2-5 4-8 8-8s6 3 8 8M11 24v5m18-5v5"/>
    </g>
  </svg>;
}

function BridgeIllustration() {
  return <svg className="bridge-art" viewBox="0 0 560 310" role="img" aria-label="Illustration of an arched bridge">
    <defs>
      <pattern id="bridge-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0v24" fill="none" stroke="#a8bcaa" strokeWidth=".7" opacity=".45"/></pattern>
    </defs>
    <rect width="560" height="310" fill="url(#bridge-grid)"/>
    <circle cx="435" cy="71" r="35" fill="#d5ae80" opacity=".8"/>
    <g fill="none" stroke="#78917d" strokeWidth="1.2" opacity=".8">
      <path d="M0 238c56-16 94-11 143-4s98 14 150 4 99-16 150-9 79 7 117 0"/>
      <path d="M0 253c61-15 102-7 150-1s96 8 151-2 105-12 157-6 71 5 102 0"/>
    </g>
    <g stroke="#315745" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M49 197h462v12H49z" fill="#b4c9b4"/>
      <path d="M76 197C115 95 188 54 280 54s165 41 204 143h-18C429 110 362 73 280 73S131 110 94 197Z" fill="#c7d7c2"/>
      <path d="M95 197c37-86 101-123 185-123s148 37 185 123" fill="none"/>
      <path d="M112 194v-33m22 33v-63m24 63v-87m26 87V90m28 104V79m29 115V73m39 121V72m39 122V73m29 121V79m28 115V90m26 104v-87m24 87v-63m22 63v-33" fill="none" strokeWidth="1.5"/>
      <path d="M68 209h30v33H68zm394 0h30v33h-30z" fill="#a6bda7"/>
      <path d="M61 242h44m382 0h-32M48 191h464" fill="none"/>
    </g>
    <g fill="none" stroke="#6d8774" strokeWidth="1.2" strokeLinecap="round">
      <path d="M26 269h121m22 0h60m18 0h115m21 0h145M65 282h89m18 0h141m20 0h114"/>
    </g>
  </svg>;
}

const team = [
  ['Abhay Chaudhary', '2304920100006', 'abhaychaudhary2023@gmail.com'],
  ['Abhigya Chand Singh', '2304920100008', 'itisabhigyasingh.kccitm@gmail.com'],
  ['Ankit Yadav', '2304920100036', 'ankityadav.kccitm@gmail.com'],
  ['Om Parihar', '2304920100135', 'Omparihar864@gmail.com'],
];

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function getRoute() {
  const [path, query = ''] = (window.location.hash.slice(1) || '/').split('?');
  return { path: ['/', '/candidate', '/employer'].includes(path) ? path : '/', query: new URLSearchParams(query) };
}

const sampleProfiles = [
  {
    role: 'Student', icon: 'student', path: '/candidate', portal: 'candidate',
    name: 'Aarav Sharma', initials: 'AS',
    details: [['Course', 'B.Tech in Computer Science'], ['College', 'Lakeside Institute of Technology'], ['Email', 'aarav@example.com']],
    tagsLabel: 'Skills', tags: ['Python', 'SQL', 'Excel'],
  },
  {
    role: 'Employer', icon: 'briefcase', path: '/employer', portal: 'employer',
    name: 'Neha Verma', initials: 'NV',
    details: [['Company', 'Northstar Analytics'], ['Position', 'Hiring Manager'], ['Email', 'neha@example.com']],
    tagsLabel: 'Hiring for', tags: ['Data Analyst Intern'],
  },
];

function AccountPreview({ path }) {
  const dialog = useRef(null);
  const [profile, setProfile] = useState(sampleProfiles[0]);
  function openPreview() {
    setProfile(sampleProfiles.find(item => item.path === path) || sampleProfiles[0]);
    dialog.current.showModal();
  }

  return <>
    <button type="button" className="primary-button account-button" aria-haspopup="dialog" onClick={openPreview}>
      <Icon name="user" size={17}/> Login / Sign Up
    </button>
    <dialog ref={dialog} className="account-dialog panel" aria-labelledby="account-title" closedby="any">
      <div className="account-heading">
        <h2 id="account-title">Login / Sign Up</h2>
        <button type="button" aria-label="Close" onClick={() => dialog.current.close()}><Icon name="close" size={21}/></button>
      </div>
      <p className="muted">No login required. Accounts are coming in V02.</p>
      <div className="segmented" role="group" aria-label="Account type">
        {sampleProfiles.map(item => <button type="button" key={item.role} aria-pressed={profile === item}
          className={profile === item ? 'selected' : ''} onClick={() => setProfile(item)}>
          <Icon name={item.icon}/> {item.role} login
        </button>)}
      </div>
      <section aria-live="polite">
        <div className="profile-heading">
          <span className="company-mark tone-0" aria-hidden="true">{profile.initials}</span>
          <div><div className="eyebrow">Sample {profile.role} profile</div><h3>{profile.name}</h3></div>
        </div>
        <dl className="profile-details">
          {profile.details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          <div><dt>{profile.tagsLabel}</dt><dd className="skill-list">{profile.tags.map(tag => <span className="skill" key={tag}>{tag}</span>)}</dd></div>
        </dl>
      </section>
      <a className="primary-button" href={path === profile.path ? window.location.hash : `#${profile.path}`} onClick={() => dialog.current.close()}>
        Go to {profile.portal} portal <Icon name="arrow" size={17}/>
      </a>
    </dialog>
  </>;
}

function Header({ path }) {
  return <header className="site-header"><nav className="header-inner page-width" aria-label="Main navigation">
    <a className="brand" href="#/" aria-label="SkillBridge AI home"><BrandMark/><span>SkillBridge <b>AI</b></span></a>
    <div className="main-nav">
      {[['/', 'Home'], ['/candidate', 'Candidate'], ['/employer', 'Employer']].map(([route, label]) =>
        <a key={route} href={`#${route}`} className={path === route ? 'active' : ''} aria-current={path === route ? 'page' : undefined}>{label}</a>)}
    </div>
    <AccountPreview path={path}/>
  </nav></header>;
}

function JobCard({ job, index }) {
  return <article className="job-card">
    <div className="job-company"><span className={`company-mark tone-${index % 3}`}>{job.company.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span><span>{job.company}</span></div>
    <h3>{job.title}</h3>
    <div className="job-meta"><span><Icon name="pin" size={15}/>{job.location}</span><span className="meta-dot">·</span><span>{job.type}</span></div>
    <div className="skill-list">{job.skills.map(skill => <span className="skill" key={skill}>{skill}</span>)}</div>
    <a className="apply-link" href={`#/candidate?job=${encodeURIComponent(job.id)}`}>Apply Now <Icon name="arrow" size={17}/></a>
  </article>;
}

function Landing({ jobs }) {
  return <main className="page-width landing">
    <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><span className="eyebrow-line"/>CAREER OPPORTUNITY PLATFORM</div>
        <h1>Bridge your skills to industry opportunities.</h1>
        <p>Discover vacancies, share your CV and connect your academic skills with the roles that need them.</p>
        <a className="primary-button" href="#vacancies" onClick={event => { event.preventDefault(); document.getElementById('vacancies')?.scrollIntoView(); }}>Explore vacancies <Icon name="down" size={17}/></a>
      </div>
      <div className="hero-art"><BridgeIllustration/></div>
    </section>
    <section className="vacancies" id="vacancies">
      <div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>OPPORTUNITIES</div><h2>Open vacancies</h2></div><span className="count-label">{jobs.length} {jobs.length === 1 ? 'vacancy' : 'vacancies'}</span></div>
      <p className="section-description">Explore available roles and apply with your CV.</p>
      <div className="job-grid">{jobs.map((job, index) => <JobCard key={job.id} job={job} index={index}/>)}</div>
      {jobs.some(job => job.sample) && <p className="sample-note">The initial vacancies are sample listings for the V01 project.</p>}
    </section>
    <section className="about-section">
      <div className="about-intro"><span className="about-icon"><Icon name="people" size={22}/></span><div><div className="eyebrow">THE PROJECT TEAM</div><h2>About us</h2><p>Group 182 · B.Tech project</p></div></div>
      <div className="team-grid">{team.map(([name, id, email]) => {
        const [local, domain] = email.split('@');
        return <div className="team-member" key={id}>
          <strong>{name}</strong>
          <a href={`mailto:${email}`}>{local}<wbr/>@{domain}</a>
          <span>{id}</span>
        </div>;
      })}</div>
    </section>
  </main>;
}

function PortalHeading({ title, children }) {
  return <div className="portal-heading"><a className="back-link" href="#/">Home</a><span className="crumb-separator">/</span><span className="crumb-current">{title}</span><h1>{title}</h1><p>{children}</p></div>;
}

function Field({ label, children, hint, full = false }) {
  return <label className={`field${full ? ' full-field' : ''}`}><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

function FilePicker({ files, onFiles, multiple = false, allowDocx = false }) {
  const id = useId();
  const accept = allowDocx ? '.pdf,.docx' : '.pdf';
  return <div className="file-picker-wrap">
    <label className="file-picker" htmlFor={id} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); onFiles(Array.from(event.dataTransfer.files)); }}>
      <input id={id} className="visually-hidden" type="file" accept={accept} multiple={multiple} onChange={event => { onFiles(Array.from(event.target.files)); event.target.value = ''; }}/>
      <span className="upload-icon"><Icon name="upload" size={22}/></span>
      <span><strong>Choose {multiple ? 'PDF files' : 'a CV file'}</strong> or drop {multiple ? 'them' : 'it'} here</span>
      <small>{allowDocx ? 'PDF or DOCX' : 'PDF'} · up to 8 MB per file</small>
    </label>
    {files.length > 0 && <div className="selected-files">{files.map((file, index) => <div className="selected-file" key={`${file.name}-${index}`}><Icon name="file" size={17}/><span>{file.name}</span><button type="button" onClick={() => onFiles(files.filter((_, i) => i !== index), true)} aria-label={`Remove ${file.name}`}>Remove</button></div>)}</div>}
  </div>;
}

function validFiles(files, allowDocx, multiple) {
  if (!multiple && files.length > 1) return 'Choose one CV file.';
  if (files.some(file => !((allowDocx ? /\.(pdf|docx)$/i : /\.pdf$/i).test(file.name)) || file.size > 8 * 1024 * 1024 || file.size === 0)) return `Choose ${allowDocx ? 'PDF or DOCX' : 'PDF'} files up to 8 MB each.`;
  return '';
}

async function uploadResume(file, details) {
  const query = new URLSearchParams({ ...details, filename: file.name });
  return api(`/api/resumes?${query}`, { method: 'POST', body: file });
}

function Candidate({ jobs, initialJob }) {
  const [mode, setMode] = useState('site');
  const [jobId, setJobId] = useState(initialJob || '');
  const [externalTitle, setExternalTitle] = useState('');
  const [externalDescription, setExternalDescription] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [files, setFiles] = useState([]);
  const [analysis, setAnalysis] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!jobId && jobs.length) setJobId(jobs[0].id); }, [jobs, jobId]);
  useEffect(() => { setAnalysis(false); setSubmitted(false); }, [mode, jobId, externalTitle, externalDescription, files]);
  const job = jobs.find(item => item.id === jobId);

  function chooseFiles(next, existing = false) {
    const issue = validFiles(next, true, false);
    setError(issue);
    if (!issue) setFiles(existing ? next : next.slice(0, 1));
  }
  function generate() {
    if ((mode === 'site' && !job) || (mode === 'external' && (!externalTitle.trim() || !externalDescription.trim()))) return setError('Add the job details before generating a preview.');
    if (!files.length) return setError('Choose a CV file before generating a preview.');
    setError(''); setAnalysis(true);
  }
  async function submit(event) {
    event.preventDefault();
    if (!job || !files.length) return setError('Select a vacancy and attach your CV.');
    setBusy(true); setError('');
    try { await uploadResume(files[0], { kind: 'application', jobId, name, email }); setSubmitted(true); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <main className="page-width portal">
    <PortalHeading title="Candidate portal">Choose a vacancy or add an external job description to prepare your CV for analysis.</PortalHeading>
    <div className="portal-grid">
      <form className="panel form-panel" onSubmit={submit}>
        <section className="form-section"><h2>Job details</h2><p className="muted">Select where the job description comes from.</p>
          <div className="segmented" aria-label="Job description source"><button type="button" className={mode === 'site' ? 'selected' : ''} onClick={() => { setMode('site'); setError(''); }}>Website vacancy</button><button type="button" className={mode === 'external' ? 'selected' : ''} onClick={() => { setMode('external'); setError(''); }}>External description</button></div>
          {mode === 'site' ? <Field label="Available vacancy"><select value={jobId} onChange={event => setJobId(event.target.value)} required><option value="" disabled>Select a vacancy</option>{jobs.map(item => <option key={item.id} value={item.id}>{item.title} · {item.company}</option>)}</select></Field> :
            <div className="field-stack"><Field label="Job title"><input value={externalTitle} onChange={event => setExternalTitle(event.target.value)} placeholder="e.g. Junior Data Analyst" maxLength={100}/></Field><Field label="Job description"><textarea value={externalDescription} onChange={event => setExternalDescription(event.target.value)} placeholder="Paste the external job description here" rows="6" maxLength={5000}/></Field></div>}
        </section>
        {mode === 'site' && <section className="form-section"><h2>Candidate details</h2><div className="field-grid"><Field label="Full name"><input required value={name} onChange={event => setName(event.target.value)} placeholder="Your full name" maxLength={100}/></Field><Field label="Email address"><input required type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" maxLength={200}/></Field></div></section>}
        <section className="form-section"><h2>Upload your CV</h2><p className="muted">Attach the CV you want to use for this role.</p><FilePicker files={files} onFiles={chooseFiles} allowDocx/></section>
        {error && <p className="notice error" role="alert">{error}</p>}
        {submitted ? <div className="notice success" role="status"><Icon name="check"/> Application submitted for {job?.title}. The employer can now access your CV.</div> :
          <div className="actions"><button className="primary-button" type="button" onClick={generate}>Generate analysis <Icon name="arrow" size={17}/></button>{mode === 'site' && <button className="secondary-button" disabled={busy} type="submit">{busy ? 'Submitting…' : 'Submit application'}</button>}</div>}
        {analysis && <div className="analysis-preview" role="status"><h3>Analysis preview</h3><p><strong>{mode === 'site' ? job?.title : externalTitle}</strong> · {files[0]?.name}</p><p>Job and CV selection is ready. Skill extraction and matching will be added in a later version.</p></div>}
      </form>
      <aside className="panel summary-panel"><div className="summary-icon"><Icon name="briefcase" size={21}/></div><h2>{mode === 'site' ? 'Vacancy details' : 'External job'}</h2>
        {mode === 'site' && job ? <><h3>{job.title}</h3><p className="summary-company">{job.company}</p><div className="job-meta"><span><Icon name="pin" size={15}/>{job.location}</span><span className="meta-dot">·</span><span>{job.type}</span></div><p className="summary-description">{job.description}</p><h4>Skills mentioned</h4><div className="skill-list">{job.skills.map(skill => <span className="skill" key={skill}>{skill}</span>)}</div></> : <p className="muted">Your pasted description will be used for the analysis preview.</p>}
      </aside>
    </div>
  </main>;
}

const emptyJob = { title: '', company: '', location: '', type: 'Internship', skills: '', description: '' };

function VacancyPublisher({ jobs, onPublished }) {
  const [form, setForm] = useState(emptyJob);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = key => event => setForm({ ...form, [key]: event.target.value });
  async function publish(event) {
    event.preventDefault(); setError(''); setMessage(''); setBusy(true);
    try {
      const job = await api('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, skills: form.skills.split(',').map(s => s.trim()).filter(Boolean) }) });
      onPublished(job); setForm(emptyJob); setMessage('Vacancy published and visible on the landing page.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="portal-grid">
    <form className="panel form-panel" onSubmit={publish}>
      <section className="form-section"><h2>Publish a vacancy</h2><p className="muted">Add the details candidates will see when they apply.</p>
        <div className="field-grid">
          <Field label="Job title"><input required value={form.title} onChange={update('title')} placeholder="e.g. Data Analyst Intern" maxLength={100}/></Field>
          <Field label="Company name"><input required value={form.company} onChange={update('company')} placeholder="Company name" maxLength={100}/></Field>
          <Field label="Location"><input required value={form.location} onChange={update('location')} placeholder="City or Remote" maxLength={100}/></Field>
          <Field label="Employment type"><select value={form.type} onChange={update('type')}>{['Internship', 'Full-time', 'Part-time', 'Contract'].map(type => <option key={type}>{type}</option>)}</select></Field>
          <Field label="Required skills" full hint="Separate skills with commas."><input required value={form.skills} onChange={update('skills')} placeholder="e.g. Python, SQL, Excel" maxLength={400}/></Field>
          <Field label="Job description" full><textarea required value={form.description} onChange={update('description')} placeholder="Describe the role and responsibilities" rows="6" maxLength={5000}/></Field>
        </div>
      </section>
      {error && <p className="notice error" role="alert">{error}</p>}{message && <p className="notice success" role="status">{message}</p>}
      <button className="primary-button" disabled={busy} type="submit">{busy ? 'Publishing…' : 'Publish vacancy'} <Icon name="arrow" size={17}/></button>
    </form>
    <aside className="panel summary-panel"><div className="summary-icon"><Icon name="briefcase" size={21}/></div><h2>Current vacancies</h2><p className="muted">{jobs.length} available on SkillBridge AI.</p>
      <div className="compact-list">{jobs.map(job => <div className="compact-item" key={job.id}><strong>{job.title}</strong><span>{job.company} · {job.location}</span>{job.sample && <small>Sample listing</small>}</div>)}</div>
    </aside>
  </div>;
}

function ResumeInbox({ jobs }) {
  const [records, setRecords] = useState([]);
  const [files, setFiles] = useState([]);
  const [jobId, setJobId] = useState('');
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    api('/api/resumes').then(data => { if (active) setRecords(data); }).catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  function chooseFiles(next) {
    const issue = validFiles(next, false, true);
    setError(issue); setMessage('');
    if (!issue) setFiles(next);
  }
  async function upload(event) {
    event.preventDefault();
    if (!files.length) return setError('Choose at least one PDF resume.');
    setBusy(true); setError(''); setMessage('');
    let completed = 0;
    try {
      for (const file of files) {
        const record = await uploadResume(file, { kind: 'direct', jobId });
        setRecords(current => [record, ...current]); completed++;
      }
      setMessage(`${completed} ${completed === 1 ? 'resume' : 'resumes'} uploaded.`);
    } catch (err) { setError(`${completed ? `${completed} uploaded. ` : ''}${err.message}`); }
    finally { setFiles(current => current.slice(completed)); setBusy(false); }
  }
  const visible = records.filter(record => filter === 'all' || record.kind === filter).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return <div className="resume-layout">
    <form className="panel form-panel" onSubmit={upload}><section className="form-section"><h2>Upload resumes</h2><p className="muted">Select one or more PDF resumes for direct upload.</p>
      <Field label="Associate with a vacancy" hint="Optional"><select value={jobId} onChange={event => setJobId(event.target.value)}><option value="">General upload</option>{jobs.map(job => <option key={job.id} value={job.id}>{job.title} · {job.company}</option>)}</select></Field>
      <FilePicker files={files} onFiles={chooseFiles} multiple/>
    </section>
      {error && <p className="notice error" role="alert">{error}</p>}{message && <p className="notice success" role="status">{message}</p>}
      <button className="primary-button" type="submit" disabled={busy || !files.length}>{busy ? 'Uploading…' : 'Upload resumes'} <Icon name="upload" size={17}/></button>
    </form>
    <section className="panel inbox-panel"><div className="inbox-heading"><div><h2>Resume inbox</h2><p className="muted">Applications from candidates and direct uploads.</p></div>
      <Field label="Show"><select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All resumes</option><option value="application">Applications</option><option value="direct">Direct uploads</option></select></Field></div>
      {loading ? <p className="empty-state">Loading resumes…</p> : visible.length ? <div className="inbox-list">{visible.map(record => <div className="inbox-row" key={record.id}>
        <span className="summary-icon"><Icon name="file" size={20}/></span><div className="record-details"><strong>{record.name || record.filename}</strong><span>{record.filename}{record.email ? ` · ${record.email}` : ''}</span><small>{record.kind === 'application' ? 'Application' : 'Direct upload'} · {record.jobTitle || 'General'} · {new Date(record.createdAt).toLocaleDateString()}</small></div>
        <a className="download-link" href={`/api/resumes/${record.id}/file`} download={record.filename}>Download</a>
      </div>)}</div> : <div className="empty-state"><Icon name="file" size={26}/><strong>No resumes to show</strong><span>Submitted and uploaded resumes will appear here.</span></div>}
    </section>
  </div>;
}

function Employer({ jobs, onPublished }) {
  const [tab, setTab] = useState('vacancies');
  return <main className="page-width portal">
    <PortalHeading title="Employer portal">Publish opportunities and access resumes submitted to SkillBridge AI.</PortalHeading>
    <div className="portal-tabs" aria-label="Employer tools"><button className={tab === 'vacancies' ? 'active' : ''} onClick={() => setTab('vacancies')}>Vacancies</button><button className={tab === 'resumes' ? 'active' : ''} onClick={() => setTab('resumes')}>Resumes</button></div>
    {tab === 'vacancies' ? <VacancyPublisher jobs={jobs} onPublished={onPublished}/> : <ResumeInbox jobs={jobs}/>}
  </main>;
}

function App() {
  const [route, setRoute] = useState(getRoute);
  const [jobs, setJobs] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  function loadJobs() {
    setLoading(true); setError('');
    api('/api/jobs').then(setJobs).catch(err => setError(err.message)).finally(() => setLoading(false));
  }
  useEffect(() => { loadJobs(); }, []);
  useEffect(() => {
    const change = () => { setRoute(getRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  return <div className="app-shell"><Header path={route.path}/>
    {error && <div className="page-width notice error" role="alert">Could not load vacancies. <button type="button" onClick={loadJobs}>Retry</button></div>}
    {route.path === '/' && <Landing jobs={jobs}/>}
    {route.path === '/candidate' && <Candidate key={route.query.toString()} jobs={jobs} initialJob={route.query.get('job')}/>}
    {route.path === '/employer' && <Employer jobs={jobs} onPublished={job => setJobs(current => [job, ...current])}/>}
    {loading && <div className="page-width loading-note" role="status">Loading vacancies…</div>}
    <footer className="site-footer"><div className="page-width footer-inner"><span>SkillBridge AI</span><span>Bridging student skills with industry opportunities</span></div></footer>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
