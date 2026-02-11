import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { ArrowLeft, Building2, Users, Award, FileText, Shield, Pause, Play, XCircle, Loader2, Clock } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface TenantDetail {
  org: {
    id: string;
    name: string;
    status: "ACTIVE" | "SUSPENDED" | "CLOSED";
    address: string | null;
    createdAt: string;
    closedAt: string | null;
    suspendedAt: string | null;
    sessionVersion: number;
  };
  stats: {
    totalUsers: number;
    activeUsers: number;
    totalAssignments: number;
    completedAssignments: number;
    totalCertificates: number;
    totalAuditEvents: number;
    lastExportDate: string | null;
  };
  users: {
    id: string;
    name: string;
    email: string;
    role: string;
    jobFunction: string | null;
    isActive: boolean;
    createdAt: string;
  }[];
  recentAuditEvents: {
    id: string;
    type: string;
    actorUserId: string | null;
    metadata: Record<string, any>;
    createdAt: string;
  }[];
  deletionRequests: {
    id: string;
    reason: string | null;
    status: string;
    createdAt: string;
  }[];
}

export default function AdminTenantDetailPage() {
  const params = useParams<{ orgId: string }>();
  const { toast } = useToast();
  const [suspendReason, setSuspendReason] = useState("");
  const [closeConfirmName, setCloseConfirmName] = useState("");

  const { data, isLoading } = useQuery<TenantDetail>({
    queryKey: ["/api/admin/tenants", params.orgId],
  });

  const suspendMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/admin/tenants/${params.orgId}/suspend`, { reason: suspendReason });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tenants", params.orgId] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tenants"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/overview"] });
      toast({ title: "Organization suspended" });
      setSuspendReason("");
    },
    onError: (err: any) => toast({ variant: "destructive", title: "Failed", description: err.message }),
  });

  const unsuspendMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/admin/tenants/${params.orgId}/unsuspend`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tenants", params.orgId] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tenants"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/overview"] });
      toast({ title: "Organization unsuspended" });
    },
    onError: (err: any) => toast({ variant: "destructive", title: "Failed", description: err.message }),
  });

  const closeMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/admin/tenants/${params.orgId}/close`, { reason: "Closed by platform admin" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tenants", params.orgId] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tenants"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/overview"] });
      toast({ title: "Organization closed permanently" });
      setCloseConfirmName("");
    },
    onError: (err: any) => toast({ variant: "destructive", title: "Failed", description: err.message }),
  });

  if (isLoading || !data) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 gap-4">{[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-28" />)}</div>
      </div>
    );
  }

  const { org, stats, users: orgUsers, recentAuditEvents, deletionRequests } = data;

  const statusBadge = () => {
    switch (org.status) {
      case "ACTIVE": return <Badge variant="default" className="bg-green-600 dark:bg-green-700">Active</Badge>;
      case "SUSPENDED": return <Badge variant="default" className="bg-yellow-600 dark:bg-yellow-700">Suspended</Badge>;
      case "CLOSED": return <Badge variant="destructive">Closed</Badge>;
      default: return <Badge variant="secondary">{org.status}</Badge>;
    }
  };

  const statCards = [
    { label: "Total Users", value: stats.totalUsers, icon: Users },
    { label: "Active Users", value: stats.activeUsers, icon: Users },
    { label: "Certificates", value: stats.totalCertificates, icon: Award },
    { label: "Audit Events", value: stats.totalAuditEvents, icon: Shield },
    { label: "Assignments", value: stats.totalAssignments, icon: FileText },
    { label: "Completed", value: stats.completedAssignments, icon: FileText },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-4 flex-wrap">
        <Link href="/admin/tenants">
          <Button variant="ghost" size="icon" data-testid="button-back-tenants">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <Building2 className="h-6 w-6 text-muted-foreground" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold" data-testid="text-tenant-name">{org.name}</h1>
            {statusBadge()}
          </div>
          <p className="text-sm text-muted-foreground">Created {new Date(org.createdAt).toLocaleDateString()}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map(s => (
          <Card key={s.label}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <s.icon className="h-3 w-3 text-muted-foreground" />
            </CardHeader>
            <CardContent><span className="text-xl font-bold">{s.value}</span></CardContent>
          </Card>
        ))}
      </div>

      {org.status !== "CLOSED" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Actions</h2>
          </CardHeader>
          <CardContent className="flex items-center gap-4 flex-wrap">
            {org.status === "ACTIVE" && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" data-testid="button-suspend-tenant">
                    <Pause className="mr-2 h-4 w-4" /> Suspend
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Suspend {org.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will block all users in this organization from logging in. Data will be retained.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <Input
                    placeholder="Reason (optional)"
                    value={suspendReason}
                    onChange={e => setSuspendReason(e.target.value)}
                    data-testid="input-suspend-reason"
                  />
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => suspendMutation.mutate()} data-testid="button-confirm-suspend">
                      {suspendMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Suspend Organization
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}

            {org.status === "SUSPENDED" && (
              <Button variant="outline" onClick={() => unsuspendMutation.mutate()} disabled={unsuspendMutation.isPending} data-testid="button-unsuspend-tenant">
                {unsuspendMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                Unsuspend
              </Button>
            )}

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" data-testid="button-close-tenant">
                  <XCircle className="mr-2 h-4 w-4" /> Close Organization
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Close {org.name} permanently?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently close the organization. All users will be deactivated and cannot log in.
                    Data will be retained for compliance. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Type "{org.name}" to confirm</label>
                  <Input
                    value={closeConfirmName}
                    onChange={e => setCloseConfirmName(e.target.value)}
                    placeholder={org.name}
                    data-testid="input-close-confirm"
                  />
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => closeMutation.mutate()}
                    disabled={closeConfirmName !== org.name || closeMutation.isPending}
                    data-testid="button-confirm-close"
                  >
                    {closeMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Close Permanently
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>
      )}

      {org.status === "CLOSED" && (
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <XCircle className="h-4 w-4" />
              <span>This organization was closed on {org.closedAt ? new Date(org.closedAt).toLocaleDateString() : "N/A"}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {org.status === "SUSPENDED" && org.suspendedAt && (
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-2 text-yellow-600 dark:text-yellow-400">
              <Pause className="h-4 w-4" />
              <span>Suspended since {new Date(org.suspendedAt).toLocaleDateString()}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {deletionRequests.length > 0 && (
        <Card>
          <CardHeader><h2 className="font-semibold">Deletion Requests</h2></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {deletionRequests.map(dr => (
                <div key={dr.id} className="flex items-center justify-between gap-4 text-sm p-2 rounded-md bg-muted/50">
                  <div>
                    <span className="font-medium">{dr.status}</span>
                    {dr.reason && <span className="text-muted-foreground ml-2">— {dr.reason}</span>}
                  </div>
                  <span className="text-muted-foreground">{new Date(dr.createdAt).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><h2 className="font-semibold">Users ({orgUsers.length})</h2></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 pr-4">Name</th>
                  <th className="text-left py-2 pr-4">Email</th>
                  <th className="text-left py-2 pr-4">Role</th>
                  <th className="text-left py-2 pr-4">Job</th>
                  <th className="text-left py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {orgUsers.map(u => (
                  <tr key={u.id} className="border-b last:border-0" data-testid={`row-user-${u.id}`}>
                    <td className="py-2 pr-4 font-medium">{u.name}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{u.email}</td>
                    <td className="py-2 pr-4"><Badge variant="secondary">{u.role?.replace("_", " ")}</Badge></td>
                    <td className="py-2 pr-4 text-muted-foreground">{u.jobFunction || "—"}</td>
                    <td className="py-2">
                      {u.isActive
                        ? <Badge variant="default" className="bg-green-600 dark:bg-green-700">Active</Badge>
                        : <Badge variant="secondary">Inactive</Badge>
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><h2 className="font-semibold">Recent Audit Events</h2></CardHeader>
        <CardContent>
          {recentAuditEvents.length === 0 ? (
            <p className="text-muted-foreground text-sm">No audit events recorded.</p>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {recentAuditEvents.map(e => (
                <div key={e.id} className="flex items-start gap-3 text-sm py-2 border-b last:border-0">
                  <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <span className="font-medium">{e.type.replace(/_/g, " ")}</span>
                    <span className="text-muted-foreground ml-2">{new Date(e.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
