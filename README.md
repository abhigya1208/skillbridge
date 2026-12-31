# SkillBridge AI

**Bridging Student Skills with Industry Opportunities**
B.Tech final-year project · V06 · Local development and presentation

Students can compare a PDF resume with a vacancy or a pasted description, save CVs and track applications. Employers can publish vacancies, manage applications, import PDFs, screen resumes and review shortlists. The Spring Boot service calculates all matches. Optional Google Gemini guidance is separate.

[Final verification report](V06-REPORT.md) · [Student portal](http://127.0.0.1:5173/#/candidate) · [Employer portal](http://127.0.0.1:5173/#/employer)

## Start on the configured Windows computer

Open the project folder containing `package.json` and `backend` in VS Code. Select **Terminal → New Terminal** and use PowerShell. If the website is already running, open the link below. Stop the running services before reinstalling dependencies or starting a second copy.

```powershell
npm.cmd ci
npm.cmd run dev
```

The first command installs the versions in `package-lock.json`. Run it on a fresh checkout and after dependency changes. For later starts, use just `npm.cmd run dev`. One terminal is enough. Wait for Vite to print the address.

| Service | Local address |
| --- | --- |
| Website | [http://127.0.0.1:5173](http://127.0.0.1:5173) |
| Student portal | [http://127.0.0.1:5173/#/candidate](http://127.0.0.1:5173/#/candidate) |
| Employer portal | [http://127.0.0.1:5173/#/employer](http://127.0.0.1:5173/#/employer) |
| Spring Boot | http://127.0.0.1:8080 |
| Public API check | [http://127.0.0.1:8080/api/jobs](http://127.0.0.1:8080/api/jobs) |
| MySQL on this computer | `127.0.0.1:3317`, database `skillbridge` |
| Typical new MySQL installation | `127.0.0.1:3306`, database `skillbridge` |

The launcher recognizes the existing local setup under `%LOCALAPPDATA%\SkillBridgeAI`. It starts the configured MySQL instance if needed, reads `local.properties` outside Git, builds and tests Spring Boot, then starts Vite. The portable JDK and Maven there are optional on other computers. Vite proxies `/api` to Spring Boot. Use one browser hostname consistently for session cookies.

## First setup on another computer

### 1. Install prerequisites

Use VS Code with its integrated terminal, Git, Node.js 24 LTS or 22.12+, npm, a full JDK 21, Apache Maven 3.9+ and MySQL Community Server 8.4 with the MySQL client. Set `JAVA_HOME` to the JDK directory. Put Java, Maven, Node and MySQL on `PATH`. Restart VS Code after editing environment variables. The first installation needs network access for npm and Maven dependencies.

```powershell
git --version
node --version
npm.cmd --version
java -version
javac -version
mvn.cmd -version
mysql --version
```

Maven should report Java 21. On macOS or Linux, omit the `.cmd` suffixes. The examples below use Windows PowerShell.

### 2. Get the source

Use the checkout containing V06. If cloning after the team shares this version, run the following once.

```powershell
git clone https://github.com/abhigya1208/skillbridge.git
cd skillbridge
code .
```

In the terminal at the repository root, confirm `package.json` shows version `0.6.0`. Install dependencies.

```powershell
npm.cmd ci
```

### 3. Create a private database

Start MySQL using Windows **Services** or the MySQL installer. Connect as an administrator. Adjust the port if needed.

```powershell
mysql --host=127.0.0.1 --port=3306 --user=root --password
```

Enter the administrator password at the prompt. On a new installation, run these statements once. MySQL displays a generated password for the new account. Keep it in a private password manager. See the [MySQL CREATE USER reference](https://dev.mysql.com/doc/refman/8.4/en/create-user.html).

```sql
CREATE DATABASE skillbridge CHARACTER SET utf8mb4;
CREATE USER 'skillbridge'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES, INDEX
  ON skillbridge.* TO 'skillbridge'@'localhost';
EXIT;
```

For an existing V02–V04 database, back it up first and reuse the existing account. Spring runs `schema.sql` and `skills.sql` on startup. These create missing tables and populate the skill dictionary. V06 adds `direct_shortlists`. No sample vacancies or demo accounts are created. Earlier sample listings are excluded from new applications and matching. Existing application history is preserved.

### 4. Configure the backend terminal

Set these variables in the PowerShell terminal that will start the backend. The password prompt keeps the value out of command history. Repeat for a new terminal or configure equivalent private user environment variables outside the project.

```powershell
$env:DB_URL = 'jdbc:mysql://127.0.0.1:3306/skillbridge?connectionTimeZone=UTC'
$env:DB_USER = 'skillbridge'
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL application password' -AsSecureString)).Password
$env:RESUME_DIR = Join-Path $HOME '.skillbridge\resumes'
```

| Variable | Purpose |
| --- | --- |
| `DB_PASSWORD` | Required for the new database account. The configured Windows computer already has a private configuration. |
| `DB_URL`, `DB_USER` | Default to the local database on 3306 and the user `skillbridge`. Setting `DB_URL` overrides automatic selection of the portable Windows database. |
| `RESUME_DIR` | Optional private, writable storage. The default is `.skillbridge/resumes` in your home directory. Keep it outside the checkout and public folders. |
| `PORT` | Optional Spring port. Defaults to 8080 in development or 4173 for `npm start`. |
| `SKILLBRIDGE_API` | Optional Vite proxy target for separate terminals. The default is `http://127.0.0.1:8080`. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional server-side guidance settings. No key is needed for applications or matching. |

The launcher reads the process environment. A project `.env` file is unnecessary. Never put passwords, API keys or resumes in Git. No manual JWT secret is required for local use.

### 5. Start the project

**One terminal** runs the API and React development server together.

```powershell
npm.cmd run dev
```

**Two terminals** let you restart Spring Boot or Vite independently. Use this option if one service is already running. Both start in the project root.

Terminal 1 uses the variables from step 4. The launcher runs Maven tests, packages the JAR and starts Spring Boot on port 8080.

```powershell
npm.cmd run backend
```

Terminal 2 runs the React frontend on port 5173.

```powershell
npm.cmd run frontend
```

Open [SkillBridge AI](http://127.0.0.1:5173). A response of `[]` from [/api/jobs](http://127.0.0.1:8080/api/jobs) means the connection works and no open vacancies exist. Use the address printed by Vite if it chose another port.

For a local presentation with the frontend packaged into Spring Boot, first stop the development services. In the configured backend terminal, run `npm.cmd start` and open [http://127.0.0.1:4173](http://127.0.0.1:4173). This uses the same database. It is a local build.

If you prefer direct Maven commands on a standard installation with the variables set, the two backend commands are

```powershell
mvn.cmd -f backend/pom.xml clean package
java -jar backend/target/skillbridge.jar --server.port=8080
```

### 6. Stop and restart

Press **Ctrl+C** in the running terminal. With two terminals, stop each service separately. Confirm termination if the Windows shell asks. The local MySQL service can stay running. To restart, rerun the chosen start command in the configured terminal. Changes to Java, server environment variables or SQL require a backend restart. Vite reloads React edits automatically.

## Demonstration workflow

1. Register an **Employer** and complete the profile. Publish a vacancy with specific comma-separated skills, such as Java, SQL and Git.
2. Use a separate browser profile or a private window for the **Student**. Use a different email. Tabs in the same browser profile share a session.
3. Open **Resume analysis**, select the vacancy and a text-based PDF, then choose **Generate analysis**. Try **External description** to compare a different role. A guest can also analyze one PDF.
4. Choose **Submit application** while signed in. **My applications** shows the current status. Replacing or removing a saved CV preserves the version already submitted.
5. Open the employer's **Applicants** tab to download the CV. Use **Resumes** to upload additional PDFs for the vacancy. General uploads can be included explicitly.
6. Open **Screening**, select a vacancy and run the comparison. Review matches, missing skills, rank, average and frequent gaps. Shortlisting an application updates the student's status. A direct upload has a separate shortlist decision for each vacancy. Further decisions are available under **Applicants**.
7. Check the student status, then close, reopen or delete the vacancy. Deleting a vacancy preserves prior applications.

## Analysis and privacy

**Job match = 100 × distinct matching skills ÷ distinct required skills**, rounded to two decimal places. Four of six gives 66.67%. Aliases such as JS and JavaScript count once. Extra skills do not change the score. When no requirements are recognized the score is unavailable. The score measures skill mentions. Review proficiency separately.

Spring Boot and PDFBox parse one document per isolated Java worker. Each file is limited to 8 MB and each PDF to 20 pages. Text extraction supports up to 100,000 characters. Workers have a 128 MB heap, a 12-second deadline and two shared slots. Scans need a text layer. DOCX is supported for student storage and applications. DOCX and unreadable PDFs require manual review during screening. Names and section detection are best-effort.

Screening processes groups of up to five files per request. Equal percentages share a rank. The average uses only numeric matches, including genuine zeroes. The five most frequent missing skills use the same scored set. Screening results are recalculated on demand. Only human decisions change statuses. General uploads and applications are scoped to the employer who owns them.

## Activate Gemini later

Use [Google AI Studio](https://aistudio.google.com/apikey) to create a key. Follow [Google's API key guidance](https://ai.google.dev/gemini-api/docs/api-key). Stop Spring Boot and set the following variable in the backend terminal.

```powershell
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Gemini API key' -AsSecureString)).Password
```

Restart using `npm.cmd run backend` if Vite is separate, or `npm.cmd run dev` for both. For a persistent setting use Windows **Edit environment variables for your account**, add `GEMINI_API_KEY` and reopen VS Code. Never use a `VITE_` prefix. No source change is needed. The default is [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite). An optional `GEMINI_MODEL` must support structured output.

Sign in as a student and run a new analysis. Review the proposed role and skill lists, optionally include background labels, then consent to share them with Google Gemini. The PDF, raw resume sections, full job description, contact fields and match percentage are excluded. Review free-text job titles and skill labels for sensitive content. The account-bound preview expires after 15 minutes, a successful request or a restart. Guidance is advisory and may contain errors. Usage depends on Google's terms, quotas and pricing.

Without a key, the results page explains why AI guidance is unavailable. Provider errors, invalid replies and timeouts leave the calculated match available. No fallback advice is fabricated.

## Run the tests

```powershell
npm.cmd run build
npm.cmd audit
mvn.cmd -f backend/pom.xml test
```

The Java tests exercise matching, parsing, privacy, structured responses and provider failures with a local HTTP test server. They require no Gemini key. On the configured Windows machine, `npm.cmd run backend` also runs these tests with the bundled JDK and Maven.

**API tests create accounts, private files and application records. Use a separate test database and directory.** The test client is fixed to `http://127.0.0.1:18081/api`. Stop any other Spring process using the same build directory first.

On this computer, the existing private test configuration uses MySQL on 3317. Start MySQL first. Use a new PowerShell terminal without `DB_URL` or `GEMINI_API_KEY` overrides.

```powershell
$root = Join-Path $env:LOCALAPPDATA 'SkillBridgeAI'
$env:SPRING_CONFIG_ADDITIONAL_LOCATION = ([uri]"$root\check.properties").AbsoluteUri
$env:PORT = '18081'
npm.cmd run backend
```

On another machine repeat steps 3 and 4 with the database and account named `skillbridge_check`, set `$env:RESUME_DIR = Join-Path $HOME '.skillbridge\check-resumes'` and `$env:PORT = '18081'`, then run `npm.cmd run backend`. In a second terminal run

```powershell
npm.cmd run test:api
```

Stop the test server and close its terminal before starting the normal app. The suite creates disposable records and does not reset the database.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `npm.ps1` is blocked | Use `npm.cmd` in PowerShell. |
| Java or Maven missing | Check `JAVA_HOME`, `PATH` and `mvn.cmd -version`. Reopen VS Code after changes. Use JDK 21. |
| npm or Maven cannot download packages | Check internet or proxy access. Retry `npm.cmd ci` or the Maven command. Keep the lockfile. |
| MySQL connection refused | Check the Windows service and port. Run `Test-NetConnection 127.0.0.1 -Port 3306` or use 3317 on the configured computer. |
| Access denied or unknown database | Verify the schema, account grants and password using `mysql -h 127.0.0.1 -P 3306 -u skillbridge -p skillbridge`. Set the variables in the backend terminal. |
| Port in use or JAR locked | Stop the previous Spring process before rebuilding. Check `Get-NetTCPConnection -State Listen -LocalPort 8080,5173`. For a different API port set `$env:PORT = '8081'` and, if Vite is separate, `$env:SKILLBRIDGE_API = 'http://127.0.0.1:8081'` in its terminal. |
| Website opens but API fails | Check `/api/jobs` directly on 8080, wait for Spring startup and verify the Vite proxy. Use one hostname throughout. |
| Cannot sign in | Check the selected role, email and cookies. Allow a minute after repeated attempts. Use separate browser profiles for different accounts. |
| Upload or parsing rejected | Check size, format, page count, encryption and selectable text. Export a fresh PDF and retry. An inaccessible saved file can also indicate a changed `RESUME_DIR`. |
| Gemini unavailable | Verify the backend environment, restart Spring, run a new match with recognizable requirements and review the provider quota. The app still supports screening and applications. |

## Project structure

- `src/` contains React screens, the API client, Tailwind CSS and local styling.
- `backend/src/main/java/in/skillbridge/` contains Spring Security, JWT, controllers, private file handling, PDF parsing, matching and guidance.
- `backend/src/main/resources/` contains the database schema, skill dictionary and Spring configuration.
- `backend/src/test/` and `backend/test/workflows.mjs` contain Java and HTTP integration tests.
- `scripts/start.mjs` starts the local services. `vite.config.js` routes API requests during development.

Keep the app on loopback for the presentation. Public deployment needs the operational checks in the [verification report](V06-REPORT.md).
