// Local development launcher. All API requests are served by Spring Boot.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createConnection } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';

const dev = process.argv.includes('--dev');
const windows = process.platform === 'win32';
const root = join(process.env.LOCALAPPDATA || '', 'SkillBridgeAI');
const local = windows && existsSync(join(root,'local.properties')) && !process.env.DB_URL &&
  !process.env.SPRING_DATASOURCE_URL && !process.env.SPRING_CONFIG_ADDITIONAL_LOCATION;
const env = {...process.env};
const secrets = {};
const configPath = join(root,'private','admin.env');
const settings = local && existsSync(configPath) ? parseEnv(readFileSync(configPath,'utf8')) : {};
for (const name of ['GEMINI_API_KEY','ADMIN_EMAIL','ADMIN_PASSWORD_HASH','VERIFICATION_KEY']) {
  if (env[name] || settings[name]) secrets[name] = env[name] ?? settings[name];
  delete env[name];
}
const port = env.PORT || (dev || process.argv.includes('--backend') ? '8080' : '4173');
const server = 'http://127.0.0.1:' + port;

function listening(port) {
  return new Promise(resolve => {
    const socket = createConnection({host:'127.0.0.1',port:Number(port)});
    socket.once('connect',()=>{socket.destroy();resolve(true);});
    socket.once('error',()=>resolve(false));
  });
}

if (windows && existsSync(join(root,'jdk21.0.13_1'))) {
  env.JAVA_HOME = join(root,'jdk21.0.13_1');
  env.PATH = join(root,'apache-maven-3.9.16','bin') + ';' + process.env.PATH;
}
if (local) {
  env.SPRING_CONFIG_ADDITIONAL_LOCATION = pathToFileURL(join(root,'local.properties')).href;
  if (!await listening(3317)) {
    const mysql = spawn(join(root,'mysql-8.4.13.1-winx64','bin','mysqld.exe'), ['--defaults-file='+join(root,'my.ini')],
      {env,windowsHide:true,detached:true,stdio:'ignore'});
    mysql.unref();
    for (let i=0; i<60 && !await listening(3317); i++) await wait(500);
    if (!await listening(3317)) throw new Error('MySQL could not start. Check '+join(root,'mysql.log'));
  }
}
if (await listening(port)) {
  console.error('Port '+port+' is already in use. Check '+server+' or stop the existing server with Ctrl+C before restarting.');
  process.exit(1);
}
console.log('Building the Spring Boot API…');
const build = spawnSync('mvn -q -f backend/pom.xml clean package',{shell:true,env,stdio:'inherit',windowsHide:true});
if (build.error) throw build.error;
if (build.status!==0) process.exit(build.status || 1);

const java = env.JAVA_HOME ? join(env.JAVA_HOME,'bin','java') : 'java';
// A running JVM locks its JAR on Windows. Keep Maven's target free for the next build.
const runDir = mkdtempSync(join(tmpdir(),'skillbridge-'));
const jar = join(runDir,'skillbridge.jar');
process.once('exit',()=>{
  try {
    if (existsSync(jar)) unlinkSync(jar);
    rmdirSync(runDir);
  } catch { console.warn('Could not remove this run’s temporary files in '+runDir); }
});
copyFileSync('backend/target/skillbridge.jar',jar);
const app = spawn(java,['-jar',jar,'--server.port='+port],{
  env: {...env,...secrets}, stdio:'inherit',windowsHide:true
});
let vite, stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  vite?.kill();
  app.kill();
}
// Register before waiting for Spring so Ctrl+C also works during startup.
for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal,stop);
app.on('exit',code=>{
  if (!stopping) process.exitCode = code ?? 1;
  stop();
});
for (let i=0; i<120 && !stopping && !await listening(port); i++) await wait(500);
if (!stopping) {
  if (!await listening(port)) {
    stop();
    console.error('The API did not start within one minute. Check the Spring Boot logs.');
    process.exitCode = 1;
  } else if (dev) {
    const frontendEnv = Object.fromEntries(Object.entries(env).filter(([key]) =>
      !/^(DB_|SPRING_|GEMINI_|RESUME_DIR$)/i.test(key)));
    vite = spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1'],{
      env:{...frontendEnv,SKILLBRIDGE_API:server},stdio:'inherit',windowsHide:true
    });
    vite.on('exit',code=>{
      if (!stopping) process.exitCode = code ?? 1;
      stop();
    });
  } else console.log('SkillBridge AI is running at '+server);
}
