import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Shield,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Users,
  BookOpen,
  Clock,
  Award,
  TrendingUp,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

interface MyAssignment {
  id: string;
  moduleTitle: string;
  track: string;
  status: string;
  dueDate: string | null;
  moduleId: string;
}

interface DashboardData {
  role: string;
  complianceStatus: "COMPLIANT" | "AT_RISK" | "NON_COMPLIANT";
  riskScore: number;
  riskFactors: string[];
  totalStaff: number;
  activeStaff: number;
  totalAssignments: number;
  completedAssignments: number;
  overdueAssignments: number;
  inProgressAssignments: number;
  certificatesIssued: number;
  completionPercentage: number;
  recentActivity: { type: string; description: string; date: string }[];
  myAssignments?: MyAssignment[];
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case "COMPLIANT":
      return <CheckCircle className="h-8 w-8 text-green-500" />;
    case "AT_RISK":
      return <AlertTriangle className="h-8 w-8 text-yellow-500" />;
    default:
      return <XCircle className="h-8 w-8 text-red-500" />;
  }
}

function statusColor(status: string) {
  switch (status) {
    case "COMPLIANT": return "bg-green-500/10 text-green-700 dark:text-green-400";
    case "AT_RISK": return "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400";
    default: return "bg-red-500/10 text-red-700 dark:text-red-400";
  }
}

function riskColor(score: number) {
  if (score <= 30) return "text-green-600 dark:text-green-400";
  if (score <= 60) return "text-yellow-600 dark:text-yellow-400";
  return "text-red-600 dark:text-red-400";
}

function riskProgressColor(score: number) {
  if (score <= 30) return "[&>div]:bg-green-500";
  if (score <= 60) return "[&>div]:bg-yellow-500";
  return "[&>div]:bg-red-500";
}

function assignmentStatusBadge(status: string) {
  switch (status) {
    case "COMPLETED": return <Badge variant="default" data-testid="badge-completed">Completed</Badge>;
    case "OVERDUE": return <Badge variant="destructive" data-testid="badge-overdue">Overdue</Badge>;
    case "IN_PROGRESS": return <Badge variant="secondary" data-testid="badge-in-progress">In Progress</Badge>;
    default: return <Badge variant="outline" data-testid="badge-assigned">Assigned</Badge>;
  }
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<DashboardData>({
    queryKey: ["/api/dashboard"],
  });

  const isAdmin = data?.role === "OWNER" || data?.role === "OFFICE_ADMIN" || data?.role === "COMPLIANCE_OFFICER";

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32" />)}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-dashboard-title">
          {isAdmin ? "Compliance Dashboard" : "My Dashboard"}
        </h1>
        <p className="text-muted-foreground">Welcome back, {user?.name}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card data-testid="card-compliance-status">
          <CardContent className="p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm text-muted-foreground">
                  {isAdmin ? "Compliance Status" : "My Status"}
                </p>
                <div className={`mt-2 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold ${statusColor(data.complianceStatus)}`}>
                  <StatusIcon status={data.complianceStatus} />
                  {data.complianceStatus.replace("_", " ")}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {isAdmin ? (
          <Card data-testid="card-risk-score">
            <CardContent className="p-6">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">Audit Risk Score</p>
                  <p className={`mt-1 text-3xl font-bold ${riskColor(data.riskScore)}`}>{data.riskScore}</p>
                  <Progress value={data.riskScore} className={`mt-2 h-2 ${riskProgressColor(data.riskScore)}`} />
                </div>
                <TrendingUp className="h-5 w-5 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card data-testid="card-my-progress">
            <CardContent className="p-6">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <p className="text-sm text-muted-foreground">My Progress</p>
                  <p className="mt-1 text-3xl font-bold">{data.completionPercentage}%</p>
                  <Progress value={data.completionPercentage} className="mt-2 h-2" />
                </div>
                <BookOpen className="h-5 w-5 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        )}

        {isAdmin && (
          <Card data-testid="card-active-staff">
            <CardContent className="p-6">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm text-muted-foreground">Active Staff</p>
                  <p className="mt-1 text-3xl font-bold">{data.activeStaff}</p>
                  <p className="text-xs text-muted-foreground">{data.totalStaff} total members</p>
                </div>
                <Users className="h-5 w-5 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        )}

        {!isAdmin && (
          <Card data-testid="card-my-assignments">
            <CardContent className="p-6">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm text-muted-foreground">Assignments</p>
                  <p className="mt-1 text-3xl font-bold">{data.totalAssignments}</p>
                  <p className="text-xs text-muted-foreground">{data.completedAssignments} completed</p>
                </div>
                <BookOpen className="h-5 w-5 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        )}

        <Card data-testid="card-certificates">
          <CardContent className="p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm text-muted-foreground">
                  {isAdmin ? "Certificates Issued" : "My Certificates"}
                </p>
                <p className="mt-1 text-3xl font-bold">{data.certificatesIssued}</p>
                <p className="text-xs text-muted-foreground">This year</p>
              </div>
              <Award className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      </div>

      {!isAdmin && data.myAssignments && data.myAssignments.length > 0 && (
        <Card data-testid="card-my-training">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <div>
              <h3 className="font-semibold">My Training Assignments</h3>
              <p className="text-sm text-muted-foreground">Complete your assigned training modules</p>
            </div>
            <BookOpen className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="pt-2">
            <ul className="space-y-3">
              {data.myAssignments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-4 rounded-md border p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Badge variant="outline" className="shrink-0">{a.track}</Badge>
                    <div className="min-w-0">
                      <p className="font-medium truncate">{a.moduleTitle}</p>
                      {a.dueDate && (
                        <p className="text-xs text-muted-foreground">
                          Due: {new Date(a.dueDate).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {assignmentStatusBadge(a.status)}
                    {a.status !== "COMPLETED" && (
                      <Link href={`/app/training/${a.moduleId}`}>
                        <Button size="sm" data-testid={`button-start-training-${a.id}`}>
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card data-testid="card-training-progress">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <div>
              <h3 className="font-semibold">Training Progress</h3>
              <p className="text-sm text-muted-foreground">
                {isAdmin ? "Staff assignment completion" : "Your training completion"}
              </p>
            </div>
            <BookOpen className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            <div className="flex items-center justify-between text-sm">
              <span>Overall Completion</span>
              <span className="font-medium">{data.completionPercentage}%</span>
            </div>
            <Progress value={data.completionPercentage} className="h-3" />
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-md bg-green-500/10 p-3 text-center">
                <p className="text-2xl font-bold text-green-700 dark:text-green-400">{data.completedAssignments}</p>
                <p className="text-xs text-muted-foreground">Completed</p>
              </div>
              <div className="rounded-md bg-blue-500/10 p-3 text-center">
                <p className="text-2xl font-bold text-blue-700 dark:text-blue-400">{data.inProgressAssignments}</p>
                <p className="text-xs text-muted-foreground">In Progress</p>
              </div>
              <div className="rounded-md bg-red-500/10 p-3 text-center">
                <p className="text-2xl font-bold text-red-700 dark:text-red-400">{data.overdueAssignments}</p>
                <p className="text-xs text-muted-foreground">Overdue</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-risk-factors">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <div>
              <h3 className="font-semibold">{isAdmin ? "Risk Factors" : "Action Items"}</h3>
              <p className="text-sm text-muted-foreground">
                {isAdmin ? "Items affecting your compliance score" : "Items requiring your attention"}
              </p>
            </div>
            <Shield className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="pt-2">
            {data.riskFactors.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CheckCircle className="mb-2 h-8 w-8 text-green-500" />
                <p className="text-sm font-medium">
                  {isAdmin ? "No risk factors detected" : "All caught up"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isAdmin ? "Your practice is fully compliant" : "No pending items"}
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {data.riskFactors.map((factor, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-yellow-500" />
                    <span>{factor}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card data-testid="card-recent-activity">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
          <div>
            <h3 className="font-semibold">Recent Activity</h3>
            <p className="text-sm text-muted-foreground">
              {isAdmin ? "Latest compliance events" : "Your recent activity"}
            </p>
          </div>
          <Clock className="h-5 w-5 text-muted-foreground" />
        </CardHeader>
        <CardContent className="pt-2">
          {data.recentActivity.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No recent activity</p>
          ) : (
            <ul className="space-y-3">
              {data.recentActivity.map((event, i) => (
                <li key={i} className="flex items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-3 min-w-0 flex-wrap">
                    <Badge variant="secondary" className="text-xs shrink-0">{event.type}</Badge>
                    <span className="truncate">{event.description}</span>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{event.date}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
