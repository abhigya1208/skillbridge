import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleJobs } from './seed.mjs';

const dataDir = fileURLToPath(new URL('./data/', import.meta.url));
const filesDir = join(dataDir, 'resumes');
const storePath = join(dataDir, 'store.json');
const maxFileBytes = 8 * 1024 * 1024;
let storePromise;
let writes = Promise.resolve();

function getStore() {
  if (!storePromise) storePromise = readFile(storePath, 'utf8')
    .then(JSON.parse)
    .catch(error => {
      if (error.code === 'ENOENT') return { jobs: [], resumes: [] };
      throw error;
    });
  return storePromise;
}

function saveStore() {
  writes = writes.catch(() => {}).then(async () => {
    await mkdir(dataDir, { recursive: true });
    await writeFile(storePath, JSON.stringify(await getStore(), null, 2));
  });
  return writes;
}

function reply(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function fail(status, message) {
  return Object.assign(new Error(message), { status });
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw fail(413, 'The file or request is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function clean(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export async function handleApi(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    const store = await getStore();
    const jobs = [...store.jobs].reverse().concat(sampleJobs);

    if (url.pathname === '/api/jobs' && req.method === 'GET') return reply(res, 200, jobs);
    if (url.pathname === '/api/jobs' && req.method === 'POST') {
      let input;
      try { input = JSON.parse((await readBody(req, 32 * 1024)).toString()); }
      catch (error) { if (error.status) throw error; throw fail(400, 'Invalid vacancy details.'); }
      const job = {
        id: randomUUID(), title: clean(input.title, 100), company: clean(input.company, 100),
        location: clean(input.location, 100), type: clean(input.type, 30),
        description: clean(input.description, 5000),
        skills: Array.isArray(input.skills) ? [...new Set(input.skills.map(s => clean(s, 50)).filter(Boolean))].slice(0, 12) : [],
        sample: false, createdAt: new Date().toISOString(),
      };
      if (!job.title || !job.company || !job.location || !job.description || !job.skills.length ||
          !['Internship', 'Full-time', 'Part-time', 'Contract'].includes(job.type)) {
        throw fail(400, 'Complete all vacancy fields and add at least one skill.');
      }
      store.jobs.push(job);
      try { await saveStore(); } catch (error) { store.jobs = store.jobs.filter(j => j.id !== job.id); throw error; }
      return reply(res, 201, job);
    }

    if (url.pathname === '/api/resumes' && req.method === 'GET') return reply(res, 200, store.resumes);
    if (url.pathname === '/api/resumes' && req.method === 'POST') {
      const kind = url.searchParams.get('kind');
      const jobId = clean(url.searchParams.get('jobId'), 100);
      const job = jobs.find(j => j.id === jobId);
      const name = clean(url.searchParams.get('name'), 100);
      const email = clean(url.searchParams.get('email'), 200);
      const filename = basename(clean(url.searchParams.get('filename'), 200).replaceAll('\\', '/'));
      const extension = filename.split('.').at(-1)?.toLowerCase();
      if (!['application', 'direct'].includes(kind)) throw fail(400, 'Invalid upload type.');
      if ((jobId && !job) || (kind === 'application' && !job)) throw fail(400, 'Select an available vacancy.');
      if (kind === 'application' && (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw fail(400, 'Enter a name and valid email.');
      if (!(extension === 'pdf' || (kind === 'application' && extension === 'docx'))) throw fail(400, 'Choose a supported resume file.');
      const bytes = await readBody(req, maxFileBytes);
      if ((extension === 'pdf' && bytes.subarray(0, 5).toString() !== '%PDF-') ||
          (extension === 'docx' && bytes.subarray(0, 2).toString() !== 'PK')) throw fail(400, 'The selected file does not match its extension.');
      const id = randomUUID();
      const record = { id, kind, jobId, jobTitle: job?.title || '', name, email, filename, extension,
        size: bytes.length, createdAt: new Date().toISOString() };
      await mkdir(filesDir, { recursive: true });
      const filePath = join(filesDir, id);
      await writeFile(filePath, bytes);
      store.resumes.push(record);
      try { await saveStore(); } catch (error) {
        store.resumes = store.resumes.filter(r => r.id !== id);
        await unlink(filePath).catch(() => {});
        throw error;
      }
      return reply(res, 201, record);
    }

    const match = url.pathname.match(/^\/api\/resumes\/([a-f0-9-]+)\/file$/);
    if (match && req.method === 'GET') {
      const record = store.resumes.find(r => r.id === match[1]);
      if (!record) throw fail(404, 'Resume not found.');
      const bytes = await readFile(join(filesDir, record.id));
      res.writeHead(200, {
        'Content-Type': record.extension === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(record.filename).replaceAll("'", '%27')}`,
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      });
      return res.end(bytes);
    }
    return reply(res, 404, { error: 'Endpoint not found.' });
  } catch (error) {
    if (!error.status) console.error(error);
    if (!res.headersSent) reply(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong. Please try again.' });
  }
}
