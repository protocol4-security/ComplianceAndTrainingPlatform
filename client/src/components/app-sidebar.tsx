import { useLocation, Link } from "wouter";
import {
  LayoutDashboard,
  Building2,
  Users,
  BookOpen,
  FileText,
  Shield,
  Bell,
  Download,
  CreditCard,
  LogOut,
  Moon,
  Sun,
  Settings,
  Wrench,
  Award,
  ClipboardList,
  ClipboardCheck,
} from "lucide-react";
import logoImg from "@assets/Transparent_Logo_1770822581443.png";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { useQuery } from "@tanstack/react-query";

const mainNav = [
  { title: "Dashboard", url: "/app", icon: LayoutDashboard, testId: "link-dashboard" },
  { title: "Organization", url: "/app/org", icon: Building2, testId: "link-organization", adminOnly: true },
  { title: "Staff", url: "/app/staff", icon: Users, testId: "link-staff", adminOnly: true },
  { title: "Training", url: "/app/training", icon: BookOpen, testId: "link-training" },
  { title: "My Certificates", url: "/app/certificates", icon: Award, testId: "link-certificates" },
  { title: "My Documents", url: "/app/docs/assigned", icon: FileText, testId: "link-my-docs" },
];

const complianceNav = [
  { title: "Compliance Tasks", url: "/app/tasks", icon: ClipboardCheck, testId: "link-tasks" },
  { title: "Compliance Docs", url: "/app/docs", icon: FileText, testId: "link-docs" },
  { title: "Training Tracker", url: "/app/tracker", icon: ClipboardList, testId: "link-tracker" },
  { title: "Module Builder", url: "/app/builder", icon: Wrench, testId: "link-builder" },
  { title: "Records", url: "/app/records", icon: FileText, testId: "link-records" },
  { title: "Audit Log", url: "/app/audit-log", icon: Shield, testId: "link-audit-log" },
  { title: "Reminders", url: "/app/reminders", icon: Bell, testId: "link-reminders" },
  { title: "Exports", url: "/app/exports", icon: Download, testId: "link-exports" },
];

const settingsNav = [
  { title: "Settings", url: "/app/settings", icon: Settings, testId: "link-settings" },
  { title: "Billing", url: "/app/billing", icon: CreditCard, testId: "link-billing", ownerOnly: true },
];

export function AppSidebar() {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const { data: reminders } = useQuery<{ overdueCount: number }>({
    queryKey: ["/api/reminders/summary"],
    enabled: !!user,
  });

  const isActive = (url: string) => {
    if (url === "/app") return location === "/app";
    return location.startsWith(url);
  };

  const initials = user?.name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?";

  const isAdmin = user?.role === "OWNER" || user?.role === "OFFICE_ADMIN" || user?.role === "COMPLIANCE_OFFICER";

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <Link href="/app" data-testid="link-logo">
          <div className="flex items-center gap-2">
            <img src={logoImg} alt="Protocol4" className="h-8 w-8 object-contain" />
            <div className="flex flex-col">
              <span className="text-sm font-semibold leading-tight">Protocol4</span>
              <span className="text-xs text-sidebar-foreground/60 leading-tight">Dental Compliance & Training Platform</span>
            </div>
          </div>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Main</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNav.map((item) => {
                if ((item as any).adminOnly && !isAdmin) return null;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isActive(item.url)}>
                      <Link href={item.url} data-testid={item.testId}>
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Compliance</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {complianceNav.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isActive(item.url)}>
                      <Link href={item.url} data-testid={item.testId}>
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                        {item.title === "Reminders" && reminders?.overdueCount ? (
                          <Badge variant="destructive" className="ml-auto text-xs">
                            {reminders.overdueCount}
                          </Badge>
                        ) : null}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>Settings</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {settingsNav.map((item) => {
                if ((item as any).ownerOnly && user?.role !== "OWNER") return null;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isActive(item.url)}>
                      <Link href={item.url} data-testid={item.testId}>
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3">
        <div className="flex items-center gap-2 rounded-md p-2">
          <Avatar className="h-8 w-8">
            <AvatarFallback className="text-xs bg-primary/10 text-primary">{initials}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-sm font-medium truncate">{user?.name}</span>
            <span className="text-xs text-muted-foreground truncate">{user?.role?.replace("_", " ")}</span>
          </div>
          <div className="flex gap-1">
            <Button size="icon" variant="ghost" onClick={toggleTheme} data-testid="button-theme-toggle">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button size="icon" variant="ghost" onClick={logout} data-testid="button-logout">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
