# Protocol4 Compliance

## Overview
Protocol4 Compliance is a multi-tenant SaaS web application designed for dental offices. Its primary purpose is to streamline and manage HIPAA and OSHA compliance. Key capabilities include comprehensive training modules, quizzes, certificate generation, detailed compliance recordkeeping, audit export functionalities, automated reminders, and an audit-risk dashboard. The project aims to provide a robust solution for dental practices to maintain regulatory adherence, minimize audit risks, and ensure staff are adequately trained and certified.

## User Preferences
I prefer clear and concise communication. When making changes, please ask for confirmation before implementing major architectural shifts or significant code overhauls. I value iterative development with frequent, small updates rather than large, infrequent ones. Ensure that any code adheres to modern TypeScript and React best practices, favoring readability and maintainability.

## System Architecture
The application is built as a multi-tenant SaaS web application with a clear separation between frontend and backend.

**Frontend**: Developed using React 18 with TypeScript, Vite, TailwindCSS, and shadcn/ui. It employs a flat routing pattern with `wouter v3` for managing routes, each wrapped in a `ProtectedRoute`. State management is handled by TanStack React Query, optimizing data fetching and caching. The UI features a dark/light theme toggle.

**Backend**: Built with Express.js and TypeScript, handling API requests and business logic. It implements Role-Based Access Control (RBAC) middleware for secure endpoint access.

**Database**: PostgreSQL is used as the primary data store, with Drizzle ORM providing a type-safe interface for database interactions. Shared types and schemas are defined using Drizzle and Zod.

**Authentication**: Session-based authentication is implemented with `bcrypt` for password hashing and secure cookies in production environments. The authentication flow incorporates email-based verification, password resets, two-factor authentication (via email OTP using Twilio Verify), and an invite system with various provisioning modes.

**File Storage**: Evidence files (compliance task uploads) are stored in Replit Object Storage (GCS) for persistence across deployments. Files are uploaded via multer memory storage, then saved to GCS using the `@google-cloud/storage` client. Downloads stream from GCS through the server via `GET /api/evidence/:evidenceId/download`. Helper functions in `server/routes.ts` (`uploadToObjectStorage`, `downloadFromObjectStorage`, `deleteFromObjectStorage`, `existsInObjectStorage`) handle all GCS operations. The `PRIVATE_OBJECT_DIR` environment variable defines the storage path prefix.

**Key Features & System Design**:
- **Multi-tenancy**: Organizations are isolated, and data access is strictly controlled by `orgId`.
- **Role-Based Access Control (RBAC)**: Defined roles (OWNER, OFFICE_ADMIN, COMPLIANCE_OFFICER, STAFF) govern user permissions across the application.
- **Compliance Management**:
    - **Training Modules**: Supports HIPAA and OSHA training, quizzes, and certificate generation. Includes a Custom Module Builder for creating, editing, publishing, and versioning custom training content.
    - **Training Assignment & Tracking**: Features include assigning training by job role or to the entire office, "Assign at Hire" functionality, and a comprehensive Training Tracker for monitoring staff progress.
    - **Compliance Tasks**: Manages non-training compliance activities with templates, instances, checklists, and evidence uploads. This contributes to the overall risk score.
- **Audit Readiness**: Provides audit exports, an audit event log, and an audit-risk dashboard that combines training and task compliance. Audit pack exports generate a ZIP file containing compliance summaries, staff rosters, training records, certificates, and all uploaded evidence files.
- **User & Staff Management**: Includes staff management, custom job functions, and a CSV bulk staff upload feature.
- **Platform Administration**: A separate platform admin interface (`/admin/*`) allows for tenant management, including suspending or closing organizations.
- **Office Policies (Compliance Documents)**:
    - **Office Policies Page**: 3-tab layout — "Office Policies" (all published docs), "Pending Acknowledgements", and "Completed" acknowledgements. Accessible to all users via sidebar.
    - **Read-Only Document View**: Non-admin users see a clean read-only view with markdown rendering and an embedded Acknowledge button. Triggered by `?readonly=1` query param or non-admin user status.
    - **Document Settings**: `requireAnnualAck` and `assignOnHire` boolean flags on compliance documents, toggled via checkboxes in the document edit dialog.
    - **Annual Re-Acknowledgement**: POST `/api/doc-assignments/check-annual-reack` endpoint checks if ACKNOWLEDGED assignments for documents with `requireAnnualAck` need re-acknowledgement in the current calendar year. Uses `doc_acknowledgements.acknowledgedAt` for accurate date detection. Called from the Office Policies page on load.
    - **Assign-on-Hire**: When new staff are added via POST `/api/staff`, published documents with `assignOnHire=true` are automatically assigned to the new user.
    - **Enriched Assignments**: Assignment lists include assignee names (not raw user IDs). Dashboard activity shows human-readable descriptions.
    - **Staff Detail Integration**: Staff detail page includes a "Document Acknowledgements" section showing assigned documents and their status.
    - **Email Notifications**: SendGrid emails sent when documents are assigned for acknowledgment (`sendDocAssignedEmail` in email service).
- **Email & Notifications**: Integrates SendGrid for email services, including notifications for assignments, password resets, invites, document assignments, and 2FA.

## External Dependencies
- **PostgreSQL**: Primary database for all application data.
- **Vite**: Frontend build tool.
- **TailwindCSS**: Utility-first CSS framework for styling.
- **shadcn/ui**: UI component library.
- **TanStack React Query**: Data fetching and state management for the frontend.
- **wouter v3**: Frontend routing library.
- **Express.js**: Backend web framework.
- **Drizzle ORM**: TypeScript ORM for PostgreSQL.
- **Zod**: Schema validation library, used with Drizzle.
- **bcrypt**: Password hashing library.
- **SendGrid**: Email service for sending application emails (notifications, verification, password resets).
- **Twilio Verify**: Used for email-based One-Time Passcode (OTP) for two-factor authentication.
- **archiver**: Node.js library for creating ZIP archives (used for audit pack exports).
- **@google-cloud/storage**: GCS client for Replit Object Storage (persistent evidence file storage).