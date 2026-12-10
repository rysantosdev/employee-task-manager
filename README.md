# Taskline · Employee Task Management

Taskline is a single-workspace employee task dashboard. Create, view, edit, and delete tasks, search titles and descriptions as you type, and track counts across all three statuses. Express stores every task in SQLite and serves all reads and writes through a REST API.

## Technology stack

| Technology | Role and reason |
| --- | --- |
| React and Vite | React manages dashboard, search, and form state. Vite runs the frontend development server and bundles the production client. |
| Node.js and Express | Express keeps routes, validation, and HTTP error handling small and explicit. |
| SQLite via Node's `node:sqlite` | A local database file provides persistence without a separate database service or additional driver. |
| Tailwind CSS | Utility classes and shared component styles provide consistent spacing, responsive layouts, and focus states. |
| Fetch API | The browser's built-in client handles same-origin requests without an HTTP dependency. |
| Git and npm workspaces | Git tracks source and the dependency lockfile. The npm workspace installs both apps with one command. |

## Prerequisites and installation

- Node.js 24 LTS or later, with npm.
- Git if cloning the repository.
- Microsoft Edge or another installed Chromium browser if running the browser tests.

Run the commands from the repository root. The examples use `npm.cmd` for Windows PowerShell, where execution policy can block `npm.ps1`. On macOS or Linux, use `npm` in place of `npm.cmd`.

```powershell
npm.cmd ci
```

## Run locally

Start the API in one terminal:

```powershell
npm.cmd run dev:server
```

Start Vite in a second terminal:

```powershell
npm.cmd run dev:client
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173), or use the URL printed by Vite. The API listens on `127.0.0.1:3001`. Vite proxies `/api` requests to Express in development.

To build and serve the dashboard and API from one origin:

```powershell
npm.cmd run build
npm.cmd start
```

Open [http://127.0.0.1:3001](http://127.0.0.1:3001).

### Configuration

Set environment variables in the shell that launches the appropriate process. Defaults work without configuration.

| Variable | Default | Applies to |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Express listen address |
| `PORT` | `3001` | Express listen port |
| `DATABASE_PATH` | `server/database/data/tasks.sqlite` | Express and the seed script. Use an absolute path when overriding. |
| `API_TARGET` | `http://127.0.0.1:3001` | Vite API proxy target. Set this to the backend URL when using another port. |
| `BROWSER_EXECUTABLE` | Installed Microsoft Edge | Browser tests. Set this to the absolute path of a Chromium executable to override the default. |

## SQLite and sample data

Express creates the default directory, database, and schema on startup. Tasks persist in the same database file across restarts. To insert eight fictional tasks into an empty database, run:

```powershell
npm.cmd run seed
```

The seed command skips databases that already contain tasks. Set `DATABASE_PATH` to the same file for both the server and the seed command if using a custom location. Database files, build output, and local environment files are Git-ignored.

## REST API

| Method and path | Result | Success |
| --- | --- | --- |
| `GET /api/tasks` | Array of tasks, newest created first | `200 OK` |
| `GET /api/tasks/:id` | One task | `200 OK` |
| `POST /api/tasks` | Create a task and return it with a `Location` header | `201 Created` |
| `PUT /api/tasks/:id` | Replace the editable fields and return the updated task | `200 OK` |
| `DELETE /api/tasks/:id` | Delete the task. The response body is empty. | `204 No Content` |

Send `Content-Type: application/json` for `POST` and `PUT`. Example request body:

```json
{
  "title": "Prepare onboarding checklist",
  "description": "Document first-week activities for new team members.",
  "status": "In Progress",
  "dueDate": "2027-01-15"
}
```

The API generates the numeric `id`. Titles must contain 1–120 characters after trimming. Descriptions are optional strings of up to 2,000 characters and default to an empty string. Status must be exactly `Pending`, `In Progress`, or `Completed`. The due date must be a valid calendar date in `YYYY-MM-DD` format. `PUT` requires the same fields as `POST`. When omitted on update, description becomes empty.

Errors use the shape `{ "error": "…" }`. Field validation errors also include a `fields` object mapping field names to messages. Invalid input, IDs, or malformed JSON return `400`. Missing tasks or API routes return `404`. Oversized request bodies return `413`. Unsupported encodings return `415`. Unexpected failures return `500` with a generic message.

## Project structure and design decisions

```text
client/
  public/           Application icon
  src/
    components/     Task table, form and confirmation dialogs, display formatting
    pages/          Dashboard, summary, search, and task state
    services/       Fetch client
server/
  database/         SQLite schema, queries, and fictional seed data
  middleware/       Request validation and error responses
  routes/           Task REST endpoints
  test/             Automated API and restart tests
  app.js            Express application factory
  index.js          Server entry point
tests/
  dashboard.mjs     Headless Chromium checks against the built app
```

- The app is intended for one local workspace, with no accounts or task assignments.
- Search matches case-insensitive substrings in titles and descriptions. The dashboard searches its API-loaded list and computes totals from the full list. It applies successful writes to that list as soon as the server responds.
- Due dates are calendar dates. The API stores the selected value directly, and the browser formats it without changing the selected day.
- SQLite uses parameterized queries and a database constraint on status. React renders task content as text. The API binds to loopback by default.
- The browser allows 10 seconds for a task API request, including the response body. After a write times out, the dialog keeps the entered values and offers **Close and refresh**. Dismissing the dialog reloads the task list without sending another write. Check the refreshed list before starting a new attempt because the server may have processed the request.

## Testing performed

Run the backend and browser checks from the repository root:

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

### Verified

Executed on Windows 11 with Node.js `26.15.0`, npm `11.21.3`, and Microsoft Edge.

| Check | Actual result |
| --- | --- |
| Backend API | 4 passed, 0 failed. Covered all five HTTP endpoints, title and status validation, date and description validation, invalid or missing IDs, malformed and oversized bodies, and persistence across separate backend processes. |
| Browser | 4 passed, 0 failed. Covered CRUD, deletion cancellation, live title and description search, total changes with an active filter, persistence on reload, API failures, and recovery when a create reaches SQLite but its response times out. The timeout check verified retained inputs, a warning, and a list refresh with only one write. |
| Responsive layout | The browser suite checked 1440, 768, 390, and 320 px widths, including overflow, dialog fit, initial keyboard focus, and Escape to close. Screenshots of desktop, tablet, mobile, and the mobile form were visually inspected. |
| Install | `npm.cmd ci` installed successfully using the local npm cache in offline mode. |
| Development, build, and production | Both development scripts started, and GET and POST passed through Vite's Express proxy. The production build succeeded, and `npm.cmd start` served the built bundle and read the previously saved task from SQLite. |
| Seed script | `npm.cmd run seed` inserted eight fictional tasks into an empty SQLite database and skipped a second run against the same database. |

Browser tests run against real Express and temporary SQLite databases. They interrupt selected network requests to exercise error states and write screenshots to the ignored `test-results/` folder.

### Not verified

- A fresh Windows installation with Node.js 24 and an empty npm cache.
- Firefox, Safari, and a full screen-reader audit.

## Known limits and possible improvements

- Open tabs load their own snapshot of the task list. Reload the dashboard to see changes made by another tab. Live synchronization and pagination would help if the workspace grows.
- A shared deployment would need authentication, authorization, and a database backup process.

## AI prompt

```text
I want you to build a complete, working Employee Task Management web application.\

Act as a senior full-stack developer. Build the application with clean, maintainable code and a professional, modern user interface.\
Use the following technologies:\
\- Frontend: React with Vite\
\- Backend: Node.js with Express\
\- Database: SQLite\
\- Styling: Tailwind CSS\
\- API communication: Fetch API\
\- Version control: Git\
Keep the frontend and backend organized in separate folders.\
Build an employee task management application with the following features:\
Users must be able to:\
\- Create a new task.\
\- View all existing tasks.\
\- Edit an existing task.\
\- Delete a task with a confirmation before deletion.\
Every task must contain:\
\- ID: Automatically generated unique identifier.\
\- Title: Required text field.\
\- Description: Optional text field.\
\- Status: Required status with exactly three allowed values:\
&#x20; \- Pending\
&#x20; \- In Progress\
&#x20; \- Completed\
\- Due date: Required date field.\
\- Add a search input to the dashboard.\
\- Allow users to search tasks by title and description.\
\- Update the displayed results as the user types.\
\- Show an appropriate message when no matching tasks are found.\
\- Display the total number of tasks.\
\- Make sure the count updates immediately after creating or deleting a task.\
\- Count all tasks, regardless of status or current search filter.\
Create a real REST API using Node.js and Express.\

Implement the following endpoints:\
\- GET /api/tasks — Retrieve all tasks.\
\- GET /api/tasks/:id — Retrieve one task.\
\- POST /api/tasks — Create a task.\
\- PUT /api/tasks/:id — Update a task.\
\- DELETE /api/tasks/:id — Delete a task.\
Requirements:\
\- Validate incoming data.\
\- Return appropriate HTTP status codes.\
\- Handle errors properly.\
\- Prevent invalid task statuses.\
\- Use SQLite for persistent storage.\
\- Ensure task data remains available after restarting the backend server.\
\- The frontend must communicate with the backend API for all task reads and writes.\
\- Do not use localStorage or sessionStorage as a substitute for backend persistence.\
Create a clean, modern, professional dashboard.\

Design direction:\
\- Minimal and uncluttered interface.\
\- Light background.\
\- Professional typography.\
\- Consistent spacing and alignment.\
\- Clear visual hierarchy.\
\- Status badges with distinct colors.\
\- Responsive layout for desktop, tablet, and mobile.\
\- Accessible labels and form controls.\
\- Loading, success, and error states.\
The dashboard should include:\
\- Application name and navigation.\
\- Total task count.\
\- Search bar.\
\- Add Task button.\
\- Task list or task cards.\
\- Status indicators.\
\- Due dates.\
\- Edit and delete actions.\
Use a modal or another intuitive interface for creating and editing tasks.\
Create the SQLite database automatically if it does not exist.\

Include a seed script or another documented way to insert fictional sample tasks.\

Use fictional employee task information only. Do not include real personal information or credentials.\
Organize the project clearly.\

Suggested structure:\
\- client/\
&#x20; \- src/\
&#x20; \- components/\
&#x20; \- pages/\
&#x20; \- services/\
\- server/\
&#x20; \- routes/\
&#x20; \- controllers/\
&#x20; \- database/\
&#x20; \- middleware/\
You may improve this structure if you have a good technical reason.\
\- Test all CRUD operations.\
\- Test search functionality.\
\- Test task count updates.\
\- Test validation for missing titles and invalid statuses.\
\- Test database persistence after restarting the server.\
\- Test the responsive layout.\
\- Add automated backend tests for the main API operations.\
\- Handle API failures gracefully in the frontend.\
Do not claim a feature works unless you have verified it.\
Create a complete README.md containing:\
1\. Project overview.\
2\. Technology stack and reasons for choosing it.\
3\. Prerequisites.\
4\. Installation instructions.\
5\. How to configure and run the frontend and backend.\
6\. Database setup and sample data instructions.\
7\. API endpoint documentation.\
8\. Assumptions and design decisions.\
9\. Testing performed and results.\
10\. Known issues and possible improvements.\
11\. This original AI prompt under a heading called "AI prompt".\
Do not invent test results. Clearly distinguish tests that have been executed from tests that are planned.\
Before implementing the application:\
1\. Inspect the existing project and repository.\
2\. Explain the proposed architecture and project structure.\
3\. Identify any assumptions you need to make.\
4\. Break the implementation into manageable stages.\
5\. Implement the application incrementally.\
6\. Run the application and tests.\
7\. Review the code for bugs, missing requirements, and security issues.\
8\. Fix problems you discover.\
Do not skip requirements or replace the backend with mock data.\

Keep the implementation straightforward. Avoid unnecessary dependencies and features that are outside the assessment scope.\

Important: Do not commit secrets, real credentials, API keys, or environment files containing real values.\

At the end, provide:\
\- A summary of implemented features.\
\- Instructions to run the application.\
\- Tests executed and their actual results.\
\- Any remaining issues or incomplete requirements.\
\- A list of files created or modified.
```

### Follow-up Prompts

The review request was sent to check whether the implementation met the assessment requirements and to identify the smallest fixes before any changes.

```text
I want you to perform an independent code review of the current Employee Task Manager implementation.



Do not immediately modify files.



Review the application against the original assessment requirements:

1. Create, view, edit, and delete tasks.
2. Task fields: title, description, status, and due date.
3. Exactly three statuses: Pending, In Progress, Completed.
4. Search by title and description.
5. Total task count must include all tasks, regardless of search filtering.
6. Responsive desktop and mobile interface.
7. Real Express REST API.
8. SQLite persistent storage.
9. Frontend reads and writes tasks exclusively through the backend API.
10. README documentation with the original AI prompt and follow-up prompts.

Also investigate:

- Whether the SQLite database is stored in a persistent project location.
- Whether API validation is enforced on the server.
- Whether invalid task statuses can enter the database.
- Whether deleting a task requires confirmation.
- Whether API errors are handled correctly.
- Whether any secrets or real environment files are committed.
- Whether the README installation instructions work on a clean Windows machine.

For every requirement, report:

- PASS, FAIL, or NOT VERIFIED.
- Relevant files.
- Evidence supporting your conclusion.
- Any identified problems.

Do not claim tests passed unless you actually ran them.



After the review, recommend the smallest necessary fixes. Wait for my approval before modifying the code.
```

The approval prompt was sent to authorize the documentation and request recovery fixes, require regression testing, and keep Git history and staging untouched.

```text
Thank you for the independent review. I approve the three recommended fixes.



Please implement the following changes without redesigning the application or changing already-working functionality.

## Fix 1: README and Windows compatibility

- Update the Windows PowerShell installation instructions to use npm.cmd instead of npm where necessary.
- Make sure all installation, development, build, test, seed, and production commands are documented correctly.
- Add a section titled "Follow-up Prompts" under the existing "AI prompt" section.
- Include the exact follow-up prompts actually submitted during development, with one sentence explaining why each was sent.
- Preserve the original AI prompt exactly as it was initially submitted.
- Document the actual Node.js version used during testing.
- Clearly distinguish verified results from tests that have not been performed.

## Fix 2: API request timeout and dialog recovery

- Add a reasonable finite timeout to frontend API requests.
- Ensure timed-out requests do not leave the task dialog permanently disabled.
- Preserve user-entered form values when a request fails or times out.
- Display a clear and helpful error message.
- For timed-out write operations, warn the user that the server may have processed the request even if the browser did not receive the response.
- Recommend refreshing the task list before retrying an uncertain write operation.
- Ensure users can close the dialog safely.
- Do not introduce duplicate task creation during error recovery.

Add a browser regression test that simulates a stalled API request and verifies the dialog can recover.

## Fix 3: Regression testing

After making the changes:

- Run all existing backend tests.
- Run all existing browser tests.
- Run the production build.
- Verify the README commands.
- Verify that existing CRUD, search, task counts, and SQLite persistence still work.
- Report actual test results.

## Important restrictions

- Do not change the existing application architecture.
- Do not remove existing functionality.
- Do not introduce unnecessary dependencies.
- Do not modify Git history.
- Do not stage, commit, or push any files.
- Do not claim that an untested scenario passed.

At the end, show me:

1. Files modified.
2. Explanation of each fix.
3. Tests executed and their actual results.
4. Any remaining limitations.

Wait for my review before making any Git commits.
```
