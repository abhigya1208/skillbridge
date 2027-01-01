// The access token stays in this tab. Only the server can read the refresh cookie.
let session;
let renewal;
let listener;
const accounts = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('skillbridge-accounts') : null;

export function onSessionChange(callback) {
  listener = callback;
  // A sign-in or logout in another tab invalidates this tab's account and drafts.
  if (accounts) accounts.onmessage = () => window.location.reload();
  return () => {
    listener = null;
    if (accounts) accounts.onmessage = null;
  };
}

async function result(response, download) {
  if (response.status === 204) return null;
  if (response.ok && download) return response.blob();
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = response.status === 403 ? 'Access denied. Please check your account type.' : 'Request failed. Please try again.';
    throw new Error(data?.error || message);
  }
  return data;
}

async function authRequest(action, form) {
  const { token } = await result(await fetch('/api/auth/csrf'));
  const response = await fetch('/api/auth/' + action, {
    method: 'POST',
    headers: { 'X-XSRF-TOKEN': token, 'Content-Type': 'application/json' },
    body: form ? JSON.stringify(form) : undefined,
  });
  const next = await result(response);
  if (action==='refresh' && session && next && session.user.id!==next.user.id) {
    window.location.reload();
    throw new Error('Your account changed.');
  }
  if (next?.verification) return next;
  session = next;
  if (action!=='refresh') accounts?.postMessage('changed');
  listener?.(session?.user || null);
  return session?.user;
}

export function authenticate(action, form) {
  // Serialize refreshes when several tabs share the rotating cookie.
  const run = () => authRequest(action, form);
  return navigator.locks ? navigator.locks.request('skillbridge-session',run) : run();
}

// Proofs are sent only after the candidate employer confirms the complete form.
export async function submitVerification(details,verification,files,resubmitToken,progress) {
  const {token}=await result(await fetch('/api/auth/csrf'));
  const headers={'X-XSRF-TOKEN':token};
  const uploads={};
  for (const [kind,file] of Object.entries(files)) {
    progress('Uploading document '+(Object.keys(uploads).length+1)+' of '+Object.keys(files).length+'…');
    const body=new FormData();
    body.set('file',file);
    body.set('kind',kind);
    body.set('consent',String(verification.consent));
    const proof=await result(await fetch('/api/auth/verification/upload',{method:'POST',headers,body}));
    uploads[kind]=proof.id;
  }
  progress('Submitting for review…');
  const {email,password,confirmPassword,...contact}=details;
  const submission={...contact,...verification,uploads};
  headers['Content-Type']='application/json';
  if (resubmitToken) headers.Authorization='Bearer '+resubmitToken;
  await result(await fetch(resubmitToken ? '/api/employer/verification' : '/api/auth/register',{
    method:'POST',headers,body:JSON.stringify(resubmitToken ? submission :
      {role:'EMPLOYER',email,password,confirmPassword,verification:submission})
  }));
}

export function restore() {
  if (!renewal) renewal = authenticate('refresh').finally(() => { renewal = null; });
  return renewal;
}

export async function api(path, { method = 'GET', body, download = false, signal } = {}) {
  const headers = {};
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const initial = session;
  const send = () => {
    if (path !== '/jobs' && session) headers.Authorization = 'Bearer ' + session.token;
    return fetch('/api' + path, { method, headers, body, signal });
  };
  let response = await send();
  if (response.status === 401 && initial) {
    if (session === initial) await restore();
    if (session?.user.id !== initial.user.id) throw new Error('Your session ended. Please sign in again.');
    response = await send();
  }
  return result(response,download);
}
