# Local-only browser workflow E2E

These are real browser workflows, not mocked application requests or fake-provider demonstrations. All visible records are marked **E2E-SYNTHETIC**, and each test creates a new local organization plus its own admin, lecturer, and student. Existing demo/real accounts, enrollments, submissions, and grades are never borrowed.

## Prerequisites (operator/main task)

- Apply the existing local migrations through **0051, 0052, and 0053** before running. The suite does not migrate, seed global data, start servers, or build.
- Local Supabase Auth, PostgREST, PostgreSQL, and Storage must already be running. Private `materials` and `validator-uploads` buckets and the ordinary role seed must exist.
- PostgreSQL credentials must permit the same **transaction-local** `session_replication_role = replica` teardown used by [the academic fixture](../../e2e/fixtures/lecturer-academics.ts). This is only for deleting the test's own immutable records during local teardown. No trigger definitions or production functions are changed.
- Install Playwright Chromium beforehand. One worker, no retries, and Chromium's `--disable-dev-shm-usage` keep memory use constrained.
- Finish shared navigation/dashboard integration: the student dashboard's main content must link to `/app/student/research-forms`; the lecturer dashboard must expose its existing agent class selector and assignment link. Tests intentionally do not work around missing links with direct navigation.
- Start the app separately on local port 3000 (or `E2E_WORKFLOWS_BASE_URL`). Its build, if using a production build, must have been produced against **this same local Supabase**. Do not reuse a cloud-configured build.
- Export the server's environment **before starting it**, including `PINTARA_E2E_TEST=1` and `AI_PROVIDER_MODE=mandiri`. Loading these only into Playwright cannot reconfigure an existing Next process. No Gemini requests should occur; `fake` is not accepted as mandiri.

The Ubuntu preflight uses `lsof` and `/proc/<listener-pid>/environ` to verify the actual listening app process has matching local Supabase credentials and both required flags. A proxy, inaccessible process, or mismatched/reused server fails closed **before fixture creation/login**. Use a directly inspectable app process in this dev container; no forwarded public URL or cloud Supabase.

## Environment

Provide secrets through the shell's inherited environment or secret manager; do not commit them, print them, or edit environment files for this suite.

| Variable | Requirement |
| --- | --- |
| `E2E_WORKFLOWS_LOCAL` | `1`, explicit disposable-local opt-in |
| `E2E_WORKFLOWS_BASE_URL` | Optional; default `http://127.0.0.1:3000`, loopback HTTP only |
| `NEXT_PUBLIC_SUPABASE_URL` | Local loopback HTTP Supabase origin |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Key belonging to that local instance; same as app |
| `SUPABASE_SERVICE_ROLE_KEY` | Local service role key; same as app |
| `E2E_WORKFLOWS_DB_URL` | Local PostgreSQL URL; no query parameters, same database as HTTP Supabase |
| `E2E_WORKFLOWS_PASSWORD` | Dedicated disposable-actor password, at least 12 characters; supplied via environment |
| `PINTARA_E2E_TEST` | `1` in the **server** and test process |
| `AI_PROVIDER_MODE` | `mandiri` in the **server** and test process |

Actor emails are unique generated `e2e-workflow-<role>-<uuid>@test.invalid` addresses. No existing `E2E_STUDENT_*`, `E2E_LECTURER_*`, `E2E_ADMIN_*`, shared auth storage, or gradebook class ID is used.

## Commands

Discovery needs no database, credentials, running app, or migrations; global preflight is not executed by `--list`:

```sh
node node_modules/@playwright/test/cli.js test --config=playwright.workflows.config.ts --list
```

After the prerequisites and inherited environment are ready:

```sh
node node_modules/@playwright/test/cli.js test --config=playwright.workflows.config.ts
```

Select one workflow by filename, for example:

```sh
node node_modules/@playwright/test/cli.js test --config=playwright.workflows.config.ts mandiri-assignment.spec.ts
```

No `webServer` is configured, so these commands never start/build a second app or apply a migration. Avoid API debug logging around login. Traces, HARs, videos, and automatic screenshots are disabled so login credentials cannot be included; explicit screenshots are taken only after authentication at meaningful successful checkpoints.

## Coverage and intentional boundaries

1. **Research questionnaire:** admin builds draft and publishes via UI; student follows dashboard link, saves/reloads draft, exercises required-answer validation, reports a university distinct from the account tenant, consents, and submits. The final UI is read-only and the original RPC cannot overwrite the final snapshot. Admin sees the fixture's actual account identity, reported university, and every answer. CSV/JSON are downloaded through UI from the **second listing page** and compared with persisted snapshots, including optional blank answers, multiline/quoted text, and CSV formula neutralization. An additional **1,001 final responses plus one private draft** are created only within the owned tenant using the original authenticated RPCs, to test beyond the 50-row UI and 1,000-row PostgREST limits. The primary end-to-end submission is never seeded. Student/lecturer export requests must return 403; lecturer RLS must hide responses.
2. **Validator document:** lecturer uploads an original, tiny, valid one-page PDF through UI. A mislabeled invalid PDF must fail at the real endpoint and create no metadata/object. Admin sees account identity, account organization, self-reported university and separate expert metadata. Browser download bytes and checksum must match exactly. Student download and direct storage metadata access are denied.
3. **Mandiri assignment:** fixture inserts only a new class and its own student's enrollment. Lecturer writes/publishes real class material through UI, selects the actual mandiri question engine, creates two MCQ + one essay, and publishes. Student starts through UI, answers one MCQ correctly and one incorrectly, types an essay and submits. Stored answers/objective score, honest heuristic labels, teacher review, and both student/lecturer recaps are asserted. The real `submitExam` action already invokes heuristic grading; the test does **not** clear that result or guess a nonexistent grading API. A subsequent explicit lecturer batch run must preserve the reviewed score. Per-student CSV contains actual results.

The fixture removes only its owned Storage objects through Storage, then deletes owned children/parents inside a local transaction with trigger bypass, and finally removes its own Auth users. It refuses cleanup if non-fixture people/data appear in its scope. It never disables triggers globally, deletes other students' attempts, or resets a database. Interruption with SIGKILL can prevent teardown; inspect the specific `E2E-SYNTHETIC-<uuid-prefix>` tenant rather than broad deletion.

## Walkthrough artifacts and validation status

On execution, numbered PNG screenshots and actual downloads are written under the gitignored `test-results/workflows/` tree. The HTML report is under `test-results/workflows-report/`. Both successful and failed test output are retained for the main task to inspect; downloads contain only synthetic fixture identity/answers.

Adding/discovering/typechecking these tests is **not** a successful browser run. No screenshots or passing E2E claim exist until the main task runs the workflows against the prepared local app. The helper unit tests validate local guards, CSV parsing, the generated PDF with a real parser, and whether the synthetic material supports the actual mandiri generator; they do not prove browser integration.