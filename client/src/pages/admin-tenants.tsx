import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Building2, Search, ArrowLeft, Eye } from "lucide-react";
import { Link } from "wouter";

interface TenantRow {
  id: string;
  name: string;
  status: "ACTIVE" | "SUSPENDED" | "CLOSED";
  createdAt: string;
  staffCount: number;
  totalUsers: number;
  ownerEmail: string;
  ownerName: string;
  lastActivity: string;
}

export default function AdminTenantsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const { data: tenants, isLoading } = useQuery<TenantRow[]>({ queryKey: ["/api/admin/tenants"] });

  const filtered = (tenants ?? []).filter(t => {
    if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return t.name.toLowerCase().includes(q) || t.ownerEmail.toLowerCase().includes(q);
    }
    return true;
  });

  const statusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE": return <Badge variant="default" className="bg-green-600 dark:bg-green-700" data-testid={`badge-status-active`}>Active</Badge>;
      case "SUSPENDED": return <Badge variant="default" className="bg-yellow-600 dark:bg-yellow-700" data-testid={`badge-status-suspended`}>Suspended</Badge>;
      case "CLOSED": return <Badge variant="destructive" data-testid={`badge-status-closed`}>Closed</Badge>;
      default: return <Badge variant="secondary">{status}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-full" />
        {[1, 2, 3].map(i => <Skeleton key={i} className="h-20" />)}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-4 flex-wrap">
        <Link href="/admin">
          <Button variant="ghost" size="icon" data-testid="button-back-admin">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-tenants-title">Tenant Organizations</h1>
          <p className="text-muted-foreground">{filtered.length} organization{filtered.length !== 1 ? "s" : ""}</p>
        </div>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or owner email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9"
            data-testid="input-tenant-search"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]" data-testid="select-status-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="SUSPENDED">Suspended</SelectItem>
            <SelectItem value="CLOSED">Closed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        {filtered.map(tenant => (
          <Card key={tenant.id} data-testid={`card-tenant-${tenant.id}`}>
            <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <Building2 className="h-5 w-5 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-semibold truncate">{tenant.name}</h3>
                  <p className="text-sm text-muted-foreground truncate">{tenant.ownerName} ({tenant.ownerEmail})</p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {statusBadge(tenant.status)}
                <Link href={`/admin/tenants/${tenant.id}`}>
                  <Button variant="outline" data-testid={`button-view-tenant-${tenant.id}`}>
                    <Eye className="mr-2 h-4 w-4" />
                    Details
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-6 text-sm text-muted-foreground flex-wrap">
                <span>{tenant.staffCount} active / {tenant.totalUsers} total staff</span>
                <span>Created {new Date(tenant.createdAt).toLocaleDateString()}</span>
                <span>Last activity {new Date(tenant.lastActivity).toLocaleDateString()}</span>
              </div>
            </CardContent>
          </Card>
        ))}
        {filtered.length === 0 && (
          <div className="text-center text-muted-foreground py-8">No organizations match your filters.</div>
        )}
      </div>
    </div>
  );
}
