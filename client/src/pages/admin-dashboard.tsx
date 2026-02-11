import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Building2, CheckCircle, XCircle, Pause, ArrowRight } from "lucide-react";
import { Link } from "wouter";

interface OverviewData {
  totalOrgs: number;
  activeCount: number;
  suspendedCount: number;
  closedCount: number;
}

export default function AdminDashboardPage() {
  const { data, isLoading } = useQuery<OverviewData>({ queryKey: ["/api/admin/overview"] });

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-28" />)}
        </div>
      </div>
    );
  }

  const stats = [
    { label: "Total Organizations", value: data?.totalOrgs ?? 0, icon: Building2, color: "text-foreground" },
    { label: "Active", value: data?.activeCount ?? 0, icon: CheckCircle, color: "text-green-600 dark:text-green-400" },
    { label: "Suspended", value: data?.suspendedCount ?? 0, icon: Pause, color: "text-yellow-600 dark:text-yellow-400" },
    { label: "Closed", value: data?.closedCount ?? 0, icon: XCircle, color: "text-red-600 dark:text-red-400" },
  ];

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-admin-title">Platform Administration</h1>
        <p className="text-muted-foreground">Manage all tenant organizations</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Card key={s.label} data-testid={`card-stat-${s.label.toLowerCase().replace(/\s/g, "-")}`}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <span className="text-sm text-muted-foreground">{s.label}</span>
              <s.icon className={`h-4 w-4 ${s.color}`} />
            </CardHeader>
            <CardContent>
              <span className="text-2xl font-bold">{s.value}</span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Tenant Management</h2>
            <p className="text-sm text-muted-foreground">View, suspend, or close tenant organizations</p>
          </div>
          <Link href="/admin/tenants">
            <Button data-testid="button-view-tenants">
              View All Tenants
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </CardHeader>
      </Card>
    </div>
  );
}
