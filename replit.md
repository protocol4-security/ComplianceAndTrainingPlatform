# Protocol4 Compliance

## Overview
Protocol4 Compliance is a multi-tenant SaaS web app for dental offices providing HIPAA + OSHA training, quizzes, certificates, compliance recordkeeping, audit exports, reminders, and an audit-risk dashboard.

## Tech Stack
- **Frontend**: React 18 + TypeScript + Vite + TailwindCSS + shadcn/ui
- **Backend**: Express.js + TypeScript
- **Database**: PostgreSQL with Drizzle ORM
- **Auth**: Session-based with bcrypt password hashing, secure cookies in production
- **Routing**: wouter v3 (frontend, flat routing), Express (backend)
- **State**: TanStack React Query

## Architecture
- `client/` - React frontend (Vite)
- `server/` - Express backend
- `shared/` - Shared types and schemas (Drizzle + Zod)
- Frontend binds to port 5000 via Vite dev server proxy
- Flat routing pattern: each `/app/*` route is a separate `<Route>` wrapped in `ProtectedRoute`
- Auth uses `setQueryData` after login/signup for instant navigation (no race conditions)

## Key Files
- `shared/schema.ts` - All data models (organizations, users, modules, quizzes, assignments, certificates, audit events, exports)
- `server/routes.ts` - All API endpoints with RBAC middleware
- `server/storage.ts` - Database storage layer (IStorage interface + DatabaseStorage)
- `server/seed.ts` - Demo data seeder
- `server/db.ts` - PostgreSQL connection
- `client/src/App.tsx` - Main app with flat routing and ProtectedRoute wrapper
- `client/src/lib/auth.tsx` - Auth context provider (uses setQueryData for instant auth state updates)
- `client/src/lib/theme.tsx` - Dark/light theme provider
- `client/src/components/app-sidebar.tsx` - Navigation sidebar with full path links

## Pages
- `/` - Landing page
- `/login`, `/signup` - Authentication
- `/app` - Dashboard (compliance status, risk score)
- `/app/org` - Organization profile
- `/app/staff` - Staff management
- `/app/staff/:staffId` - Staff detail (info + certificates by year)
- `/app/training` - Training catalog (HIPAA + OSHA modules)
- `/app/training/:moduleId` - Module content + quiz
- `/app/builder` - Custom Module Builder (list/create custom modules)
- `/app/builder/:moduleId` - Module editor (content, quiz questions, publish/version)
- `/app/records` - Training logs + certificates
- `/app/audit-log` - Audit event log
- `/app/reminders` - Upcoming/overdue items
- `/app/exports` - Audit pack exports
- `/app/billing` - Billing stub

## Roles
- OWNER: Full access including billing
- OFFICE_ADMIN: Staff management, training, dashboards, exports
- COMPLIANCE_OFFICER: Dashboards, training assignments, reports, exports
- STAFF: Complete assigned training, take quizzes, view own certificates

## Running
- `npm run dev` starts both frontend and backend
- Database schema must be pushed via `npm run db:push` before first run
- Seed data auto-created if not present on startup

## Recent Changes (Feb 2026)
- Fixed auth race condition: login/signup now use `setQueryData` instead of `invalidateQueries`
- Fixed wouter v3 routing: switched from nested routing to flat routing pattern
- Improved session security: `secure` cookies in production, requires SESSION_SECRET env var
- Removed auto db:push from server startup to prevent slow/blocking restarts
- Login/signup API now returns orgName in response for immediate sidebar display
- Added role-based dashboard: admins see org-wide metrics, staff see personal training view
- Added staff management: edit dialog, reactivate users, Zod validation with privilege escalation prevention
- Added assign training by job role: POST /api/assignments/by-role endpoint + UI dialog
- Added password reset: admin can reset staff passwords, users can change their own password
- Added Settings page (/app/settings) with self-service password change
- Added My Certificates page (/app/certificates) for all users to view earned certs by year with printable certificates
- Audit log now shows who performed each action with human-readable event descriptions
- Training logs (records page) sorted/grouped by year
- Staff (non-admin) training catalog shows only assigned trainings with completed/not-completed status
- New API endpoints: GET /api/my-certificates, GET /api/my-training
- Added Custom Module Builder: create, edit, publish, archive, and version custom training modules
  - Accessible to OWNER, OFFICE_ADMIN, COMPLIANCE_OFFICER roles
  - Draft modules editable (content + quiz questions), published modules immutable
  - Publish requires at least 5 quiz questions and content (10+ chars)
  - Versioning: create new version from published/archived module, incrementing version number
  - Published custom modules appear in training catalog alongside library modules
  - API routes under /api/builder/modules and /api/builder/questions
  - Module schema extended with orgId, source (LIBRARY/CUSTOM), moduleTrack, status (DRAFT/PUBLISHED/ARCHIVED), createdByUserId, publishedAt, updatedAt
- Training catalog uses dynamic track tabs derived from module tracks + custom track labels (not hardcoded)
- Training content displayed in carousel format: split on "---" page breaks, prev/next navigation, dot indicators, progress bar
- Start Quiz button appears only on the last content page
- Admin can edit any module: library modules are cloned as org-specific copies via POST /api/builder/modules/:id/clone
- Custom modules appear in assign training dialogs alongside library modules
- Added Training Tracker page (/app/tracker) for admins:
  - Per-user completion progress with progress bars
  - Summary stats: active staff, overall completion, total completed, overdue count
  - Detail dialog showing each user's assigned modules with status
  - Search/filter by name, email, or job function
  - API: GET /api/training/tracker
- Added custom track labels for Module Builder:
  - Admins can create/delete custom track labels via Manage Tracks dialog
  - Track labels stored per-org in track_labels table
  - Custom tracks appear in module create/edit dropdowns alongside built-in tracks (HIPAA, OSHA, Custom)
  - Module Builder groups and sorts modules by track
  - API: GET/POST /api/builder/tracks, DELETE /api/builder/tracks/:id
  - Audit events: TRACK_CREATED, TRACK_DELETED
- Added Assign at Hire feature for training modules:
  - Toggle on each module card in training catalog (admin view) to mark as auto-assign
  - When new staff is added via POST /api/staff, all published modules with assignAtHire=true are automatically assigned
  - Due date set to 1 month from hire date
  - API: PATCH /api/modules/:id/assign-at-hire
  - Module schema extended with assignAtHire boolean field
- Added Compliance Tasks system for non-training compliance activities:
  - 5 new tables: compliance_task_templates, compliance_task_instances, compliance_task_evidence, compliance_checklist_items, compliance_checklist_item_templates
  - 8 seeded global templates (4 HIPAA, 4 OSHA) with automatic yearly instance generation
  - Task list page (/app/tasks) with KPIs, filters by track/status/year, progress tracking
  - Task detail page (/app/tasks/:taskId) with interactive checklist, evidence upload, status updates, notes
  - Completion gating: tasks require all checklist items completed + required evidence uploaded
  - Risk score integration: combined 60% training risk + 40% task risk
  - Evidence file upload/download with path traversal protection
  - API routes: GET/POST /api/tasks, GET/PATCH /api/tasks/:id, evidence and checklist management
  - Audit events: TASK_STATUS_CHANGED, EVIDENCE_UPLOADED, EVIDENCE_DELETED
- Added Custom Job Functions:
  - Organizations can create/delete custom job titles beyond the 5 built-in ones (Dentist, Hygienist, Assistant, Front Desk, Office Manager)
  - custom_job_functions table stores per-org custom job titles
  - users.jobFunction changed from enum to text to support arbitrary values
  - Manage Job Functions dialog on Staff page (similar pattern to Manage Tracks)
  - All job function dropdowns (staff, training, staff-detail) load dynamically from GET /api/job-functions
  - API: GET/POST /api/job-functions, DELETE /api/job-functions/:id
  - Audit events: JOB_FUNCTION_CREATED, JOB_FUNCTION_DELETED
- Added CSV Bulk Staff Upload:
  - Upload CSV button on Staff page opens dialog with paste textarea or file picker
  - CSV preview table shows parsed rows before import
  - All uploaded users default to STAFF role, password defaults to "Welcome123"
  - Unknown job functions are auto-created as custom job functions
  - Assign-at-hire modules automatically assigned to new users
  - Max 200 users per upload, skips existing emails
  - API: POST /api/staff/bulk-upload
  - Audit event: STAFF_BULK_UPLOADED
- Added Platform Tenant Management (Admin):
  - Platform admin role (platformRole field on users table) with separate UI at /admin/*
  - Organization status tracking: ACTIVE, SUSPENDED, CLOSED (orgStatusEnum)
  - Session version tracking on organizations to force logout on status changes
  - Admin dashboard (/admin) with org stats overview
  - Tenant list (/admin/tenants) with search/filter by name, email, status
  - Tenant detail (/admin/tenants/:orgId) with full stats, user list, audit events, actions
  - Suspend/unsuspend/close org actions with confirmation dialogs
  - Auth middleware validates org status and session version; platform admins bypass org checks
  - Deletion requests table for owner-initiated org closure tracking
  - API: GET /api/admin/overview, GET /api/admin/tenants, GET /api/admin/tenants/:orgId
  - API: POST /api/admin/tenants/:orgId/suspend, /unsuspend, /close
  - API: POST /api/org/close (owner self-close with password + name confirmation)
  - API: POST /api/org/request-deletion (owner deletion request)
  - Platform admin credentials: platform@protocol4.com / platform123
  - Owner close account UI in Settings page with confirmation dialog
  - Audit events: ORGANIZATION_SUSPENDED, ORGANIZATION_UNSUSPENDED, ORGANIZATION_CLOSED, DELETION_REQUESTED
- Added Email-Based Authentication System:
  - SendGrid email service (server/services/email.ts) with 7 notification templates
  - Twilio Verify service (server/services/twilio.ts) for email OTP with graceful degradation
  - Password reset flow: forgot-password → email with reset link → reset-password page
  - Invite flow with two provisioning modes:
    - INVITE_LINK: sends email with accept link, user sets own password
    - TEMP_PASSWORD: sets temporary password, user forced to change on first login
  - Two-factor authentication via email OTP (Twilio Verify)
  - New tables: invite_tokens, password_reset_tokens, pending_logins, email_jobs
  - New user fields: mustChangePassword, twoFactorEnabled, inviteStatus
  - New org fields: require2FA, inviteExpiryDays
  - New pages: /forgot-password, /reset-password, /accept-invite, /verify-2fa, /force-change-password
  - Settings page: 2FA toggle for users, org security settings (require 2FA, invite expiry) for admins
  - Staff page: provisioning mode selector in add staff and bulk upload dialogs
  - Login page: forgot password link, handles 2FA and must-change-password redirects
  - Training notification emails on assignment creation and quiz completion
  - API routes: forgot-password, reset-password, accept-invite, verify-otp, resend-otp, force-change-password, 2fa toggle, org security
  - Email sender: noreply@protocol4.io, links use APP_BASE_URL env var
- Added Email Verification for New Signups:
  - New signups create unverified users (emailVerified=false), send verification email, show "Check Your Email" screen
  - verification_tokens table with SHA-256 hashed tokens, 24-hour expiry
  - /verify-email page processes token from URL, auto-logs in on success, redirects to dashboard
  - Login blocks unverified users with 403, shows banner with "Resend Verification Email" button
  - Resend endpoint generates new token and sends fresh verification email
  - Email send failures propagated (not silently swallowed) so users aren't locked out
  - Verify-email endpoint checks org status (suspended/closed) matching login flow
  - All existing users marked as verified to prevent lockout
  - API: POST /api/auth/verify-email, POST /api/auth/resend-verification
- Added Fully Compliant Demo Organization:
  - "Perfect Smile Dental" org with 5 staff (owner, admin, hygienist, assistant, front desk)
  - All 10 library modules assigned to all staff, all marked COMPLETED with quiz attempts and certificates
  - All 8 compliance task instances completed with all checklist items checked
  - Compliance officer designated
  - Dashboard shows: 100% audit readiness, LOW exposure, "All Clear" card
  - 7 sample evidence files seeded (HIPAA risk assessment, NPP, BAA tracking, training reports, ECP, BBP training, chemical inventory)
  - Login: compliant@protocol4.com / demo123
- Added Audit Pack ZIP Export:
  - POST /api/exports now generates a real ZIP file containing: compliance_summary.txt, staff_roster.csv, training_records.csv, certificates.csv, and evidence/ folder with all uploaded evidence files
  - GET /api/exports/:exportId/download serves the ZIP file for download
  - Export history table shows Download ZIP button on each completed export
  - exportJobs.zipPath field stores the filename of the generated ZIP
  - Uses archiver package for ZIP generation
  - Evidence files from compliance tasks included in audit pack automatically

## Demo Accounts
- **Bright Smile Dental** (partial compliance): demo@protocol4.com / demo123
- **Perfect Smile Dental** (fully compliant): compliant@protocol4.com / demo123
- **Platform Admin**: platform@protocol4.com / platform123
