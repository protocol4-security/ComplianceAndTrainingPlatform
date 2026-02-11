import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Shield, Search, User } from "lucide-react";
import type { AuditEvent } from "@shared/schema";

interface EnrichedAuditEvent extends AuditEvent {
  actorName: string;
}

const eventColor = (type: string) => {
  if (type.includes("LOGIN")) return "default";
  if (type.includes("CERTIFICATE")) return "secondary";
  if (type.includes("EXPORT")) return "secondary";
  if (type.includes("DEACTIVATE")) return "destructive";
  return "outline";
};

const humanReadableEvent = (event: EnrichedAuditEvent): string => {
  const meta = (event.metadata || {}) as Record<string, any>;
  const actor = event.actorName;
  switch (event.type) {
    case "USER_LOGIN":
      return `${actor} logged in`;
    case "USER_LOGOUT":
      return `${actor} logged out`;
    case "ORGANIZATION_CREATED":
      return meta.orgName ? `${actor} created organization "${meta.orgName}"` : `${actor} created an organization`;
    case "STAFF_ADDED":
      return `${actor} added staff member${meta.name ? ` "${meta.name}"` : ""}`;
    case "STAFF_UPDATED":
      return `${actor} updated staff member${meta.name ? ` "${meta.name}"` : ""}`;
    case "STAFF_DEACTIVATED":
      return `${actor} deactivated${meta.name ? ` "${meta.name}"` : " a staff member"}`;
    case "STAFF_REACTIVATED":
      return `${actor} reactivated${meta.name ? ` "${meta.name}"` : " a staff member"}`;
    case "PASSWORD_RESET":
      return `${actor} reset password${meta.targetName ? ` for "${meta.targetName}"` : meta.name ? ` for "${meta.name}"` : ""}`;
    case "PASSWORD_CHANGED":
      return `${actor} changed their password`;
    case "TRAINING_ASSIGNED":
      return `${actor} assigned${meta.module ? ` "${meta.module}"` : ""} training`;
    case "TRAINING_ASSIGNED_BY_ROLE":
      return `${actor} assigned${meta.module ? ` "${meta.module}"` : " training"} to ${meta.jobFunction || "a"} role (${meta.assigned || 0} staff)`;
    case "QUIZ_COMPLETED":
      return `${actor} completed quiz${meta.module ? ` for "${meta.module}"` : ""} with score ${meta.score ?? 0}%`;
    case "CERTIFICATE_GENERATED":
      return `${actor} earned certificate${meta.module ? ` for "${meta.module}"` : ""}`;
    case "EXPORT_REQUESTED":
      return `${actor} requested an audit pack export`;
    case "MODULE_CREATED":
      return `${actor} created custom module${meta.title ? ` "${meta.title}"` : ""}`;
    case "MODULE_PUBLISHED":
      return `${actor} published module${meta.title ? ` "${meta.title}"` : ""}`;
    case "MODULE_ARCHIVED":
      return `${actor} archived module${meta.title ? ` "${meta.title}"` : ""}`;
    case "MODULE_CLONED":
      return `${actor} cloned module${meta.originalTitle ? ` "${meta.originalTitle}"` : ""} for editing`;
    case "CUSTOM_MODULE_CREATED":
      return `${actor} created custom module${meta.title ? ` "${meta.title}"` : ""}`;
    case "CUSTOM_MODULE_PUBLISHED":
      return `${actor} published module${meta.title ? ` "${meta.title}"` : ""}`;
    case "CUSTOM_MODULE_ARCHIVED":
      return `${actor} archived module${meta.title ? ` "${meta.title}"` : ""}`;
    case "CUSTOM_MODULE_NEW_VERSION":
      return `${actor} created new version of${meta.title ? ` "${meta.title}"` : " a module"}`;
    case "TRACK_CREATED":
      return `${actor} created track label${meta.trackName ? ` "${meta.trackName}"` : ""}`;
    case "TRACK_DELETED":
      return `${actor} deleted track label${meta.trackName ? ` "${meta.trackName}"` : ""}`;
    default:
      return `${actor} performed ${event.type.replace(/_/g, " ").toLowerCase()}`;
  }
};

export default function AuditLogPage() {
  const [search, setSearch] = useState("");
  const { data: events, isLoading } = useQuery<EnrichedAuditEvent[]>({ queryKey: ["/api/audit-log"] });

  const filtered = events?.filter((e) =>
    e.type.toLowerCase().includes(search.toLowerCase()) ||
    e.actorName.toLowerCase().includes(search.toLowerCase()) ||
    humanReadableEvent(e).toLowerCase().includes(search.toLowerCase())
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
                <TableHead>Performed By</TableHead>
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
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-sm font-medium" data-testid={`text-actor-${event.id}`}>{event.actorName}</span>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-md">
                    <p className="text-sm text-muted-foreground" data-testid={`text-details-${event.id}`}>
                      {humanReadableEvent(event)}
                    </p>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                    {new Date(event.createdAt).toLocaleString()}
                  </TableCell>
                </TableRow>
              ))}
              {(!filtered || filtered.length === 0) && (
                <TableRow>
                  <TableCell colSpan={4} className="py-12 text-center text-muted-foreground">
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
