import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, authenticate, onSessionChange, restore } from './api';
import { AuthDialog } from './Auth';
import { Admin } from './Admin';
import { Dashboard } from './Dashboard';
import { Icon, JobCard, Message } from './ui';
import brand from './brand.svg';
import './styles.css';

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

function getRoute() {
  const [path, query = ''] = (window.location.hash.slice(1) || '/').split('?');
  return { path: ['/', '/candidate', '/employer', '/admin'].includes(path) ? path : '/', query: new URLSearchParams(query) };
}

function Header({ path, user, login, logout }) {
  return <header className="site-header"><nav className="header-inner page-width" aria-label="Main navigation">
    <a className="brand" href="#/" aria-label="SkillBridge AI home"><img src={brand} className="brand-mark" alt=""/><span>SkillBridge <b>AI</b></span></a>
    <div className="main-nav">
      {[['/', 'Home'], ['/candidate', 'Candidate'], ['/employer', 'Employer']].map(([route, label]) =>
        <a key={route} href={`#${route}`} className={path === route ? 'active' : ''} aria-current={path === route ? 'page' : undefined}>{label}</a>)}
    </div>
    {user ? <div className="account-links">
      <a className="account-name" title={user.name} href={user.role==='ADMIN' ? '#/admin' : user.role==='EMPLOYER' ? '#/employer' : '#/candidate'}><Icon name="user" size={17}/><span>{user.name}</span></a>
      <button className="secondary-button account-button" onClick={logout}>Log out</button>
    </div> : <button className="primary-button account-button" aria-haspopup="dialog" onClick={()=>login(path==='/employer' ? 'EMPLOYER' : 'STUDENT')}>
      <Icon name="user" size={17}/> Login / Sign Up
    </button>}
  </nav></header>;
}

function Landing({ jobs, onApply, user, login }) {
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
      <div className="job-grid">{jobs.map((job, index) => <JobCard key={job.id} job={job} index={index} onApply={onApply} user={user} login={login}/>)}</div>
      {!jobs.length && <p className="empty-state">No vacancies are open right now. Check back when employers publish new roles.</p>}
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

function App() {
  const [route,setRoute] = useState(getRoute);
  const [jobs,setJobs] = useState([]);
  const [user,setUser] = useState(null);
  const [ready,setReady] = useState(false);
  const [loginRole,setLoginRole] = useState('');
  const [loginMessage,setLoginMessage] = useState('');
  function login(role,message='') {
    setLoginRole(role);
    setLoginMessage(message);
  }
  const [error,setError] = useState('');
  const [sessionError,setSessionError] = useState('');
  const [epoch,setEpoch] = useState(0);

  function loadJobs() {
    api('/jobs').then(result=>{ setJobs(result); setError(''); }).catch(()=>setError('Could not load vacancies.'));
  }
  useEffect(()=>{
    const unsubscribe = onSessionChange(next=>{
      setUser(next);
      if (!next) setEpoch(value=>value+1);
      setSessionError('');
    });
    restore().catch(()=>setSessionError('Could not restore your session. Please check the server connection.')).finally(()=>setReady(true));
    loadJobs();
    const change = () => { setRoute(getRoute()); loadJobs(); window.scrollTo(0,0); };
    window.addEventListener('hashchange',change);
    return ()=>{ unsubscribe(); window.removeEventListener('hashchange',change); };
  },[]);

  function signedIn(account) {
    login('');
    const path = account.role==='ADMIN' ? '/admin' : account.role==='STUDENT' ? '/candidate' : '/employer';
    if (route.path!==path) window.location.hash = path;
  }

  async function logout() {
    try {
      await authenticate('logout');
      window.location.hash = '/';
    } catch { setSessionError('Unable to log out. Please reconnect and try again.'); }
  }

  const path = route.path;
  return <div className="app-shell">
    {path!=='/admin' && <Header {...{path,user,login,logout}}/>}
    {path==='/admin' && ready && <Admin {...{user,logout}}/>}
    {loginRole && <AuthDialog initialRole={loginRole} message={loginMessage} onClose={()=>login('')} onSuccess={signedIn}/>}
    {error && <div className="page-width notice error" role="alert">{error} <button onClick={loadJobs}>Retry</button></div>}
    {sessionError && <div className="page-width"><Message error={sessionError}/></div>}
    {path==='/' && <Landing jobs={jobs} user={user} login={login} onApply={()=>{ if (!user) login('STUDENT'); }}/>}
    {(path==='/candidate'||path==='/employer') && ready && <Dashboard key={epoch+path+route.query.toString()} employer={path==='/employer'}
      initialJob={route.query.get('job')} {...{user,login,jobs,loadJobs}} rename={name=>setUser(prev=>({...prev,name}))}/>}
    <footer className="site-footer"><div className="page-width footer-inner"><span>SkillBridge AI</span><span>Bridging student skills with industry opportunities</span></div></footer>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
