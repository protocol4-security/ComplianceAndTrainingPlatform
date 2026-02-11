import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useLocation, Link } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft, Mail, Briefcase, CalendarDays, Award,
  BookOpen, CheckCircle, Shield, Clock,
} from "lucide-react";
import type { User, Certificate } from "@shared/schema";

interface EnrichedCertificate extends Certificate {
  moduleName: string;
  moduleTrack: string;
}

interface StaffDetailData {
  user: User;
  certificates: EnrichedCertificate[];
  assignmentCount: number;
  completedCount: number;
}

export default function StaffDetailPage() {
  const { staffId } = useParams<{ staffId: string }>();
  const [, navigate] = useLocation();

  const { data, isLoading } = useQuery<StaffDetailData>({
    queryKey: ["/api/staff", staffId, "detail"],
    queryFn: async () => {
      const res = await fetch(`/api/staff/${staffId}/detail`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load staff member");
      return res.json();
    },
  });

  const certsByYear = useMemo(() => {
    if (!data?.certificates.length) return {};
    const grouped: Record<number, EnrichedCertificate[]> = {};
    for (const cert of data.certificates) {
      const year = new Date(cert.issuedAt).getFullYear();
      if (!grouped[year]) grouped[year] = [];
      grouped[year].push(cert);
    }
    return grouped;
  }, [data?.certificates]);

  const sortedYears = useMemo(() => {
    return Object.keys(certsByYear)
      .map(Number)
      .sort((a, b) => b - a);
  }, [certsByYear]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <p className="text-muted-foreground">Staff member not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate("/app/staff")}>
          Back to Staff
        </Button>
      </div>
    );
  }

  const { user, assignmentCount, completedCount } = data;

  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const roleName = (role: string) => {
    switch (role) {
      case "OWNER": return "Owner";
      case "OFFICE_ADMIN": return "Office Admin";
      case "COMPLIANCE_OFFICER": return "Compliance Officer";
      default: return "Staff";
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/app/staff")} data-testid="button-back-staff">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-2xl font-bold" data-testid="text-staff-detail-title">Staff Member</h1>
      </div>

      <Card data-testid="card-staff-info">
        <CardContent className="p-6">
          <div className="flex flex-wrap items-start gap-6">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="text-lg bg-primary/10 text-primary">{initials}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0 space-y-3">
              <div>
                <h2 className="text-xl font-semibold" data-testid="text-staff-name">{user.name}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" data-testid="badge-role">{roleName(user.role)}</Badge>
                  <Badge variant={user.isActive ? "default" : "destructive"} data-testid="badge-status">
                    {user.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-4 w-4 shrink-0" />
                  <span className="truncate" data-testid="text-staff-email">{user.email}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Briefcase className="h-4 w-4 shrink-0" />
                  <span data-testid="text-staff-job">{user.jobFunction || "Not set"}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <CalendarDays className="h-4 w-4 shrink-0" />
                  <span data-testid="text-staff-hire-date">
                    Hired {user.hireDate ? new Date(user.hireDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "N/A"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10">
              <BookOpen className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-assignment-count">{assignmentCount}</p>
              <p className="text-xs text-muted-foreground">Assigned Modules</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-green-100 dark:bg-green-950">
              <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-completed-count">{completedCount}</p>
              <p className="text-xs text-muted-foreground">Completed</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-amber-100 dark:bg-amber-950">
              <Award className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-certificate-count">{data.certificates.length}</p>
              <p className="text-xs text-muted-foreground">Certificates</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold" data-testid="text-certificates-heading">Certificates</h2>

        {sortedYears.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-12 text-center">
              <Award className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">No certificates earned yet.</p>
            </CardContent>
          </Card>
        ) : (
          sortedYears.map((year) => (
            <div key={year} className="space-y-3" data-testid={`section-year-${year}`}>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-muted-foreground" data-testid={`text-year-${year}`}>{year}</h3>
                <Badge variant="secondary" className="text-xs">{certsByYear[year].length}</Badge>
                <Separator className="flex-1" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {certsByYear[year].map((cert) => (
                  <Card key={cert.id} data-testid={`card-certificate-${cert.id}`}>
                    <CardContent className="flex items-start gap-3 p-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10">
                        <Award className="h-4 w-4 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm truncate" data-testid={`text-cert-module-${cert.id}`}>
                          {cert.moduleName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <Badge variant={cert.moduleTrack === "OSHA" ? "secondary" : "outline"} className="text-xs">
                            {cert.moduleTrack}
                          </Badge>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {new Date(cert.issuedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground truncate" data-testid={`text-cert-number-${cert.id}`}>
                          {cert.certificateNumber}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
