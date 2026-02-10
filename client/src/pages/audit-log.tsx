import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Shield, Search } from "lucide-react";
import type { AuditEvent } from "@shared/schema";

const eventColor = (type: string) => {
  if (type.includes("LOGIN")) return "default";
  if (type.includes("CERTIFICATE")) return "secondary";
  if (type.includes("EXPORT")) return "secondary";
  if (type.includes("DEACTIVATE")) return "destructive";
  return "outline";
};

export default function AuditLogPage() {
  const [search, setSearch] = useState("");
  const { data: events, isLoading } = useQuery<AuditEvent[]>({ queryKey: ["/api/audit-log"] });

  const filtered = events?.filter((e) =>
    e.type.toLowerCase().includes(search.toLowerCase()) ||
    JSON.stringify(e.metadata).toLowerCase().includes(search.toLowerCase())
  );

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-audit-title">Audit Log</h1>
        <p className="text-muted-foreground">Complete record of compliance-related events</p>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search events..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
          data-testid="input-audit-search"
        />
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event Type</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Date & Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered?.map((event) => (
                <TableRow key={event.id} data-testid={`row-audit-${event.id}`}>
                  <TableCell>
                    <Badge variant={eventColor(event.type) as any} className="text-xs">
                      {event.type.replace(/_/g, " ")}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-md">
                    <p className="truncate text-sm text-muted-foreground">
                      {event.metadata ? JSON.stringify(event.metadata) : "-"}
                    </p>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(event.createdAt).toLocaleString()}
                  </TableCell>
                </TableRow>
              ))}
              {(!filtered || filtered.length === 0) && (
                <TableRow>
                  <TableCell colSpan={3} className="py-12 text-center text-muted-foreground">
                    <Shield className="mx-auto mb-2 h-8 w-8 opacity-50" />
                    No audit events found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
