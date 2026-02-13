import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { AdminSidebar } from "@/components/admin-sidebar";
import { AuthProvider, useAuth } from "@/lib/auth";
import { ThemeProvider } from "@/lib/theme";
import { Skeleton } from "@/components/ui/skeleton";

import LandingPage from "@/pages/landing";
import LoginPage from "@/pages/login";
import SignupPage from "@/pages/signup";
import DashboardPage from "@/pages/dashboard";
import OrgProfilePage from "@/pages/org-profile";
import StaffPage from "@/pages/staff";
import TrainingPage from "@/pages/training";
import ModuleDetailPage from "@/pages/module-detail";
import RecordsPage from "@/pages/records";
import AuditLogPage from "@/pages/audit-log";
import RemindersPage from "@/pages/reminders";
import ExportsPage from "@/pages/exports";
import BillingPage from "@/pages/billing";
import SettingsPage from "@/pages/settings";
import BuilderPage from "@/pages/builder";
import BuilderEditPage from "@/pages/builder-edit";
import StaffDetailPage from "@/pages/staff-detail";
import MyCertificatesPage from "@/pages/my-certificates";
import TrainingTrackerPage from "@/pages/training-tracker";
import TasksPage from "@/pages/tasks";
import TaskDetailPage from "@/pages/task-detail";
import AdminDashboardPage from "@/pages/admin-dashboard";
import AdminTenantsPage from "@/pages/admin-tenants";
import AdminTenantDetailPage from "@/pages/admin-tenant-detail";
import AdminPolicyTemplatesPage from "@/pages/admin-policy-templates";
import AdminPolicyTemplateDetailPage from "@/pages/admin-policy-template-detail";
import ForgotPasswordPage from "@/pages/forgot-password";
import ResetPasswordPage from "@/pages/reset-password";
import AcceptInvitePage from "@/pages/accept-invite";
import Verify2FAPage from "@/pages/verify-2fa";
import ForceChangePasswordPage from "@/pages/force-change-password";
import VerifyEmailPage from "@/pages/verify-email";
import ComplianceDocsPage from "@/pages/compliance-docs";
import ComplianceDocDetailPage from "@/pages/compliance-doc-detail";
import ComplianceTrackerPage from "@/pages/compliance-tracker";
import MyDocsPage from "@/pages/my-docs";
import NotFound from "@/pages/not-found";

function LoadingSkeleton() {
  return (
    <div className="flex h-screen items-center justify-center">
      <div className="space-y-4 text-center">
        <Skeleton className="mx-auto h-12 w-12 rounded-md" />
        <Skeleton className="mx-auto h-4 w-32" />
      </div>
    </div>
  );
}

const ADMIN_ROLES = ["OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"];

function AppLayout({ children }: { children: React.ReactNode }) {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AppSidebar />
        <div className="flex flex-1 flex-col overflow-hidden">
          <header className="flex h-14 items-center gap-2 border-b px-4">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
          </header>
          <main className="flex-1 overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType<any> }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingSkeleton />;
  if (!user) return <Redirect to="/login" />;

  return (
    <AppLayout>
      <Component />
    </AppLayout>
  );
}

function OrgAdminRoute({ component: Component }: { component: React.ComponentType<any> }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingSkeleton />;
  if (!user) return <Redirect to="/login" />;
  if (!ADMIN_ROLES.includes(user.role)) return <Redirect to="/app" />;

  return (
    <AppLayout>
      <Component />
    </AppLayout>
  );
}

function OwnerRoute({ component: Component }: { component: React.ComponentType<any> }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingSkeleton />;
  if (!user) return <Redirect to="/login" />;
  if (user.role !== "OWNER" && user.role !== "OFFICE_ADMIN") return <Redirect to="/app" />;

  return (
    <AppLayout>
      <Component />
    </AppLayout>
  );
}

function AdminRoute({ component: Component }: { component: React.ComponentType<any> }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingSkeleton />;
  if (!user) return <Redirect to="/login" />;
  if (user.platformRole !== "PLATFORM_ADMIN") return <Redirect to="/app" />;

  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AdminSidebar />
        <div className="flex flex-1 flex-col overflow-hidden">
          <header className="flex h-14 items-center gap-2 border-b px-4">
            <SidebarTrigger data-testid="button-admin-sidebar-toggle" />
          </header>
          <main className="flex-1 overflow-y-auto">
            <Component />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/login" component={LoginPage} />
      <Route path="/signup" component={SignupPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/reset-password" component={ResetPasswordPage} />
      <Route path="/accept-invite" component={AcceptInvitePage} />
      <Route path="/verify-2fa" component={Verify2FAPage} />
      <Route path="/force-change-password" component={ForceChangePasswordPage} />
      <Route path="/verify-email" component={VerifyEmailPage} />
      <Route path="/app">{() => <ProtectedRoute component={DashboardPage} />}</Route>
      <Route path="/app/org">{() => <OrgAdminRoute component={OrgProfilePage} />}</Route>
      <Route path="/app/staff">{() => <OrgAdminRoute component={StaffPage} />}</Route>
      <Route path="/app/staff/:staffId">{() => <OrgAdminRoute component={StaffDetailPage} />}</Route>
      <Route path="/app/training">{() => <ProtectedRoute component={TrainingPage} />}</Route>
      <Route path="/app/training/:moduleId">{() => <ProtectedRoute component={ModuleDetailPage} />}</Route>
      <Route path="/app/records">{() => <OrgAdminRoute component={RecordsPage} />}</Route>
      <Route path="/app/audit-log">{() => <OrgAdminRoute component={AuditLogPage} />}</Route>
      <Route path="/app/reminders">{() => <OrgAdminRoute component={RemindersPage} />}</Route>
      <Route path="/app/exports">{() => <OrgAdminRoute component={ExportsPage} />}</Route>
      <Route path="/app/builder">{() => <OrgAdminRoute component={BuilderPage} />}</Route>
      <Route path="/app/builder/:moduleId">{() => <OrgAdminRoute component={BuilderEditPage} />}</Route>
      <Route path="/app/certificates">{() => <ProtectedRoute component={MyCertificatesPage} />}</Route>
      <Route path="/app/tracker">{() => <OrgAdminRoute component={TrainingTrackerPage} />}</Route>
      <Route path="/app/tasks">{() => <OrgAdminRoute component={TasksPage} />}</Route>
      <Route path="/app/tasks/:id">{() => <OrgAdminRoute component={TaskDetailPage} />}</Route>
      <Route path="/app/compliance">{() => <OrgAdminRoute component={ComplianceTrackerPage} />}</Route>
      <Route path="/app/docs/assigned">{() => <ProtectedRoute component={MyDocsPage} />}</Route>
      <Route path="/app/docs/:id">{() => <ProtectedRoute component={ComplianceDocDetailPage} />}</Route>
      <Route path="/app/docs">{() => <OrgAdminRoute component={ComplianceDocsPage} />}</Route>
      <Route path="/app/settings">{() => <ProtectedRoute component={SettingsPage} />}</Route>
      <Route path="/app/billing">{() => <OwnerRoute component={BillingPage} />}</Route>
      <Route path="/admin">{() => <AdminRoute component={AdminDashboardPage} />}</Route>
      <Route path="/admin/tenants">{() => <AdminRoute component={AdminTenantsPage} />}</Route>
      <Route path="/admin/tenants/:orgId">{() => <AdminRoute component={AdminTenantDetailPage} />}</Route>
      <Route path="/admin/policy-templates">{() => <AdminRoute component={AdminPolicyTemplatesPage} />}</Route>
      <Route path="/admin/policy-templates/:templateId">{() => <AdminRoute component={AdminPolicyTemplateDetailPage} />}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <Router />
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
