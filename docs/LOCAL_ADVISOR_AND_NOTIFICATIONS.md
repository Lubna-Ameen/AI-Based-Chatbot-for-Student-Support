# UTAS Muscat local advisor and notifications

## Local setup on Windows

Use Node 20 or later and an isolated MongoDB database with a restricted application account. Install dependencies on a clean checkout. Keep existing environment files private.

```powershell
npm.cmd --prefix server ci
npm.cmd --prefix client ci
winget install --id Ollama.Ollama --exact --source winget
ollama serve
```

Skip serve if the Ollama Windows application is already listening. In a separate terminal run

```powershell
ollama pull qwen3:1.7b
ollama list
node server/scripts/checkLocalAdvisor.js
if (!(Test-Path server/.env.local)) { Set-Content server/.env.local "OLLAMA_ENABLED=true" -Encoding ascii }
```

The legacy server/.env is tracked by Git. Do not put secrets there. Remove it from version control under the project owner’s change process and rotate any credentials that have ever been committed. Use a secret manager for production. Runtime environment variables take priority over the ignored server/.env.local, followed by legacy defaults. Local overrides are excluded from tests.

Set MONGO_URI, PORT (default 3002), CLIENT_ORIGINS and the existing administrator password hashes in the server environment. Use TLS with valid certificates. Set OLLAMA_ENABLED=true after pulling the model. Keep OPENAI_ENABLED=false for local operation. Keep Ollama on 127.0.0.1, restrict local access and disable cloud features and request logging. The client uses REACT_APP_API_BASE_URL. Start the two services in separate terminals.

```powershell
npm.cmd --prefix server start
npm.cmd --prefix client start
```

## Grounding and limitations

The existing advisor retrieves bilingual UTAS evidence, computes academic answers and maintains session context. The local service receives the current question, prior intent labels and the candidate answer, which can contain personal academic information. The integration does not send the complete student object. It excludes document and tutoring sessions. Treat the local host as a processor of confidential records.

Qwen3 1.7B was selected for a machine with about 7.7 GiB of RAM and no confirmed dedicated GPU. This is a provisional multilingual CPU choice. Benchmark accuracy in Omani Arabic and English, context retention, latency and concurrent load before deployment. The model generates a constrained JSON plan. The server accepts only approved openings and exact advisor answers or a clarification from the verified regulation index with an optional verbatim general definition. It does not display free-form model claims. A small list of spelling and dialect corrections can recover missed questions. A timeout of 12 seconds, a busy model, malformed output or connection failure returns the existing answer. Setting OLLAMA_ENABLED=false restores the original provider configuration.

## Delivery setup

- Configure SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS and SMTP_FROM with the university-approved relay. Use implicit TLS on 465 or required STARTTLS on 587. Check existing EMAIL_* overrides. The same relay supports account recovery. Verify the linked university address in Preferences and then opt in.
- After institutional approval, configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (registered E.164 number) and TWILIO_VERIFY_SERVICE_SID for Messaging and Verify. Enable Oman destination permissions, fraud protections, rate limits, cost alerts and sender registration. A syntactically valid configuration cannot establish provider authorization. Test with consented staging recipients. A verified profile number must match the current Oman mobile number beginning with 7 or 9. Changing the number revokes consent and verification. Demo accounts cannot verify or receive external messages.
- The language active when saving is used for future messages. New categories default off. In-app support remains on by default. Open the portal to view details. External messages omit grades, risk and support text.
- Support transitions trigger support notices. Verified non-demo academic record saves evaluate progress metrics, recommendation content and academic warnings. These are academic warning alerts, not inferred ML bands. The existing backend has no validated live student risk predictor. The existing research and demo paths are unchanged.
- A registrar integration can POST /admin/students/:id/registration-reminder with JSON containing a stable windowId (letters, digits, underscore or hyphen, at most 50 characters). Supply an authorized admin session and X-CSRF-Token. A 204 indicates processing only. The university must supply the calendar event and approved audience. No scheduled dates are invented.
- The notification_delivery MongoDB collection uses a unique hashed event and channel ID. States are pending, stored, accepted and failed. Accepted means handed to a provider. A failed or indeterminate attempt is not automatically retried. Review provider logs before manual reconciliation. Snapshot deduplication can suppress a later return to an identical academic state. Delivery runs after the academic write and is not transactional. For guaranteed recovery deploy a transactional outbox, monitored worker and authenticated provider receipt callbacks.

## Validation and deployment gates

```powershell
npm.cmd --prefix server test -- --runInBand --testTimeout=30000
npm.cmd --prefix client test -- --run --maxWorkers=1
npm.cmd --prefix client run build
```

Use staging MongoDB and verify preference persistence after logout, restart, cross-account isolation, changes of address and number, opt-out, duplicate submissions and provider rejection. Unit tests use isolated mocks. Do not run acceptance tests against live student records. Require UTAS academic review of the sources, model evaluation and sign-off for risk use, data protection and vendor review, consent and retention policies, secret rotation, budget controls, HTTPS, monitoring, backups and recovery testing before production. Session context is process-local and requires sticky routing or a reviewed shared store for multiple replicas.
