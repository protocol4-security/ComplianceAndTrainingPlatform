import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Shield,
  AlertTriangle,
  CheckCircle,
  Users,
  BookOpen,
  Clock,
  ArrowRight,
  ShieldAlert,
  ShieldCheck,
  CircleAlert,
  ClipboardList,
  FileWarning,
  Info,
  FileText,
  FileCheck,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

interface TopIssue {
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  title: string;
  description: string;
  count: number;
  ctaLabel: string;
  href: string;
  tooltipSteps?: string[];
}

interface RiskFactor {
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  title: string;
  count: number;
  ctaLabel: string;
  href: string;
}

interface MyAssignment {
  id: string;
  moduleTitle: string;
  track: string;
  status: string;
  dueDate: string | null;
  moduleId: string;
}

interface AdminDashboard {
  role: string;
  isAdmin: true;
  orgName: string;
  auditReadinessPercent: number;
  auditExposureLevel: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  totalStaff: number;
  staffFullyCompliantCount: number;
  staffNoTrainingCount: number;
  staffBehindCount: number;
  hipaaCoveragePercent: number;
  hipaaTotal: number;
  hipaaCompleted: number;
  hipaaGapCount: number;
  oshaCoveragePercent: number;
  oshaTotal: number;
  oshaCompleted: number;
  oshaGapCount: number;
  overdueAssignmentsCount: number;
  overdueTaskCount: number;
  incompleteComplianceTasksCount: number;
  totalOverdueItems: number;
  completionPercentage: number;
  topIssues: TopIssue[];
  riskFactors: RiskFactor[];
  recentActivity: { type: string; description: string; date: string }[];
  policiesCoveragePercent: number;
  policiesRequiredTotal: number;
  policiesSatisfiedCount: number;
  policiesMissingCount: number;
  policyAckCoveragePercent: number;
  policyAcksRequired: number;
  policyAcksCompleted: number;
  policyAcksOverdue: number;
  publishedOfficePoliciesCount: number;
  missingPolicies: { key: string; title: string; framework: string; description: string; remediationSteps: string[] }[];
  riskWeights: { TRAINING: number; TASKS: number; POLICIES_PRESENT: number; ACK_COVERAGE: number };
  riskComponents: { trainingRisk: number; taskRisk: number; policiesPresentRisk: number; ackCoverageRisk: number };
}

interface StaffDashboard {
  role: string;
  isAdmin: false;
  orgName: string;
  jobFunction: string;
  completionPercentage: number;
  totalAssignments: number;
  completedAssignments: number;
  overdueAssignments: number;
  riskFactors: string[];
  myAssignments: MyAssignment[];
}

type DashboardData = AdminDashboard | StaffDashboard;

function exposureColor(level: string) {
  switch (level) {
    case "LOW": return "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20";
    case "MODERATE": return "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/20";
    case "HIGH": return "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20";
    case "CRITICAL": return "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20";
    default: return "bg-muted text-muted-foreground";
  }
}

function exposureSubtitle(level: string) {
  switch (level) {
    case "LOW": return "Your practice is well-documented and audit-ready.";
    case "MODERATE": return "Minor gaps exist. A few items need attention before an audit.";
    case "HIGH": return "If audited today, documentation gaps would likely be cited.";
    case "CRITICAL": return "Significant compliance gaps exist. Immediate action required to reduce audit exposure.";
    default: return "";
  }
}

function readinessRingColor(pct: number) {
  if (pct >= 90) return "text-green-500";
  if (pct >= 70) return "text-yellow-500";
  if (pct >= 40) return "text-orange-500";
  return "text-red-500";
}

function readinessTrackColor(pct: number) {
  if (pct >= 90) return "stroke-green-500/15";
  if (pct >= 70) return "stroke-yellow-500/15";
  if (pct >= 40) return "stroke-orange-500/15";
  return "stroke-red-500/15";
}

function severityBadge(severity: "CRITICAL" | "HIGH" | "MEDIUM") {
  switch (severity) {
    case "CRITICAL":
      return <Badge variant="destructive" data-testid="badge-severity-critical">Critical</Badge>;
    case "HIGH":
      return <Badge className="bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20 no-default-hover-elevate no-default-active-elevate" variant="outline" data-testid="badge-severity-high">High</Badge>;
    case "MEDIUM":
      return <Badge variant="secondary" data-testid="badge-severity-medium">Medium</Badge>;
  }
}

function coverageBarColor(pct: number) {
  if (pct >= 90) return "[&>div]:bg-green-500";
  if (pct >= 70) return "[&>div]:bg-yellow-500";
  if (pct >= 40) return "[&>div]:bg-orange-500";
  return "[&>div]:bg-red-500";
}

function ReadinessGauge({ percent }: { percent: number }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width="140" height="140" viewBox="0 0 140 140" className="-rotate-90">
        <circle cx="70" cy="70" r={radius} fill="none" strokeWidth="12" className={readinessTrackColor(percent)} />
        <circle
          cx="70" cy="70" r={radius} fill="none" strokeWidth="12"
          strokeLinecap="round"
          className={readinessRingColor(percent)}
          style={{
            strokeDasharray: circumference,
            strokeDashoffset,
            transition: "stroke-dashoffset 0.8s ease-in-out",
            stroke: "currentColor",
          }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className={`text-3xl font-bold ${readinessRingColor(percent)}`} data-testid="text-readiness-percent">{percent}%</span>
        <span className="text-xs text-muted-foreground">Ready</span>
      </div>
    </div>
  );
}

function assignmentStatusBadge(status: string) {
  switch (status) {
    case "COMPLETED": return <Badge variant="default" data-testid="badge-completed">Completed</Badge>;
    case "OVERDUE": return <Badge variant="destructive" data-testid="badge-overdue">Overdue</Badge>;
    case "IN_PROGRESS": return <Badge variant="secondary" data-testid="badge-in-progress">In Progress</Badge>;
    default: return <Badge variant="outline" data-testid="badge-assigned">Assigned</Badge>;
  }
}

function AdminDashboardView({ data, userName }: { data: AdminDashboard; userName: string }) {
  const criticalRisks = data.riskFactors.filter(r => r.severity === "CRITICAL");
  const highRisks = data.riskFactors.filter(r => r.severity === "HIGH");
  const mediumRisks = data.riskFactors.filter(r => r.severity === "MEDIUM");

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-dashboard-title">{data.orgName ? `${data.orgName} Audit Readiness` : "Audit Readiness"}</h1>
        <p className="text-muted-foreground">Welcome back, {userName}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1" data-testid="card-readiness-gauge">
          <CardContent className="flex flex-col items-center justify-center p-6 gap-3">
            <ReadinessGauge percent={data.auditReadinessPercent} />
            <div className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-semibold ${exposureColor(data.auditExposureLevel)}`} data-testid="badge-exposure-level">
              {data.auditExposureLevel === "LOW" && <ShieldCheck className="h-4 w-4" />}
              {data.auditExposureLevel === "MODERATE" && <Shield className="h-4 w-4" />}
              {data.auditExposureLevel === "HIGH" && <ShieldAlert className="h-4 w-4" />}
              {data.auditExposureLevel === "CRITICAL" && <CircleAlert className="h-4 w-4" />}
              Audit Exposure: {data.auditExposureLevel}
            </div>
            <p className="text-sm text-muted-foreground text-center max-w-xs" data-testid="text-exposure-subtitle">
              {exposureSubtitle(data.auditExposureLevel)}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2" data-testid="card-compliance-coverage">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-muted-foreground" />
              <h3 className="font-semibold">Compliance Coverage</h3>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="space-y-1 cursor-help" data-testid="tooltip-staff-compliant">
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-sm flex items-center gap-1">Staff Fully Compliant <Info className="h-3.5 w-3.5 text-muted-foreground" /></span>
                      <span className="text-sm font-semibold" data-testid="text-staff-compliant">{data.staffFullyCompliantCount} of {data.totalStaff}</span>
                    </div>
                    <Progress value={data.totalStaff > 0 ? (data.staffFullyCompliantCount / data.totalStaff) * 100 : 0} className={`h-2 ${coverageBarColor(data.totalStaff > 0 ? (data.staffFullyCompliantCount / data.totalStaff) * 100 : 0)}`} />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                  <p>{data.staffFullyCompliantCount === data.totalStaff
                    ? "All staff have completed their assigned training. Great work!"
                    : `${data.totalStaff - data.staffFullyCompliantCount} staff member${data.totalStaff - data.staffFullyCompliantCount !== 1 ? "s" : ""} still need to finish assigned training.${data.staffNoTrainingCount > 0 ? ` ${data.staffNoTrainingCount} ha${data.staffNoTrainingCount !== 1 ? "ve" : "s"} no training assigned yet — assign modules via the Training page.` : ""}${data.staffBehindCount > 0 ? ` ${data.staffBehindCount} ${data.staffBehindCount !== 1 ? "are" : "is"} below 70% completion.` : ""}`
                  }</p>
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="space-y-1 cursor-help" data-testid="tooltip-overdue-items">
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-sm flex items-center gap-1">Overdue Items <Info className="h-3.5 w-3.5 text-muted-foreground" /></span>
                      <span className={`text-sm font-semibold ${data.totalOverdueItems > 0 ? "text-red-600 dark:text-red-400" : ""}`} data-testid="text-overdue-items">{data.totalOverdueItems}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {data.overdueAssignmentsCount} training + {data.incompleteComplianceTasksCount > 0 ? `${data.incompleteComplianceTasksCount} tasks` : "0 tasks"}
                    </p>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                  <p>{data.totalOverdueItems === 0
                    ? "No overdue items. Keep up the good work!"
                    : `${data.overdueAssignmentsCount > 0 ? `${data.overdueAssignmentsCount} training assignment${data.overdueAssignmentsCount !== 1 ? "s are" : " is"} past due — follow up with staff to complete them.` : ""}${data.overdueAssignmentsCount > 0 && (data.overdueTaskCount > 0 || data.incompleteComplianceTasksCount > 0) ? " " : ""}${data.incompleteComplianceTasksCount > 0 ? `${data.incompleteComplianceTasksCount} compliance task${data.incompleteComplianceTasksCount !== 1 ? "s" : ""} still need${data.incompleteComplianceTasksCount === 1 ? "s" : ""} to be completed — review them in the Tasks page.` : ""}`
                  }</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="space-y-1 cursor-help" data-testid="tooltip-hipaa-coverage">
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-sm flex items-center gap-1">HIPAA Annual Training <Info className="h-3.5 w-3.5 text-muted-foreground" /></span>
                      <span className="text-sm font-semibold" data-testid="text-hipaa-coverage">{data.hipaaCoveragePercent}%</span>
                    </div>
                    <Progress value={data.hipaaCoveragePercent} className={`h-2 ${coverageBarColor(data.hipaaCoveragePercent)}`} />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                  <p>{data.hipaaCoveragePercent === 100
                    ? "All HIPAA training assignments are complete."
                    : data.hipaaTotal === 0
                    ? "No HIPAA training has been assigned yet. Go to the Training page and assign HIPAA modules to your staff."
                    : `${data.hipaaTotal - data.hipaaCompleted} of ${data.hipaaTotal} HIPAA training assignment${data.hipaaTotal !== 1 ? "s" : ""} remain incomplete.${data.hipaaGapCount > 0 ? ` ${data.hipaaGapCount} unassigned gap${data.hipaaGapCount !== 1 ? "s" : ""} detected.` : ""} Have staff complete their HIPAA modules to reach 100%.`
                  }</p>
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="space-y-1 cursor-help" data-testid="tooltip-osha-coverage">
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-sm flex items-center gap-1">OSHA Annual Training <Info className="h-3.5 w-3.5 text-muted-foreground" /></span>
                      <span className="text-sm font-semibold" data-testid="text-osha-coverage">{data.oshaCoveragePercent}%</span>
                    </div>
                    <Progress value={data.oshaCoveragePercent} className={`h-2 ${coverageBarColor(data.oshaCoveragePercent)}`} />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                  <p>{data.oshaCoveragePercent === 100
                    ? "All OSHA training assignments are complete."
                    : data.oshaTotal === 0
                    ? "No OSHA training has been assigned yet. Go to the Training page and assign OSHA modules to your staff."
                    : `${data.oshaTotal - data.oshaCompleted} of ${data.oshaTotal} OSHA training assignment${data.oshaTotal !== 1 ? "s" : ""} remain incomplete.${data.oshaGapCount > 0 ? ` ${data.oshaGapCount} unassigned gap${data.oshaGapCount !== 1 ? "s" : ""} detected.` : ""} Have staff complete their OSHA modules to reach 100%.`
                  }</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="space-y-1 cursor-help" data-testid="tooltip-policies-coverage">
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-sm flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-muted-foreground" /> Required Policies <Info className="h-3.5 w-3.5 text-muted-foreground" /></span>
                      <span className="text-sm font-semibold" data-testid="text-policies-coverage">{data.policiesSatisfiedCount}/{data.policiesRequiredTotal}</span>
                    </div>
                    <Progress value={data.policiesCoveragePercent} className={`h-2 ${coverageBarColor(data.policiesCoveragePercent)}`} />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                  {data.policiesMissingCount === 0 ? (
                    <p>All {data.policiesRequiredTotal} required HIPAA/OSHA policies are published.</p>
                  ) : (
                    <div className="space-y-1">
                      <p>{data.policiesMissingCount} of {data.policiesRequiredTotal} minimum required policies are missing or unpublished.</p>
                      {data.missingPolicies.slice(0, 4).map((p, i) => (
                        <p key={i} className="text-xs">- {p.title} ({p.framework})</p>
                      ))}
                      {data.missingPolicies.length > 4 && <p className="text-xs">...and {data.missingPolicies.length - 4} more</p>}
                    </div>
                  )}
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="space-y-1 cursor-help" data-testid="tooltip-policy-acks">
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-sm flex items-center gap-1"><FileCheck className="h-3.5 w-3.5 text-muted-foreground" /> Policy Acknowledgments <Info className="h-3.5 w-3.5 text-muted-foreground" /></span>
                      <span className="text-sm font-semibold" data-testid="text-policy-acks">{data.policyAckCoveragePercent}%</span>
                    </div>
                    <Progress value={data.policyAckCoveragePercent} className={`h-2 ${coverageBarColor(data.policyAckCoveragePercent)}`} />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                  <p>{data.policyAcksRequired === 0
                    ? "No policy acknowledgments assigned yet. Publish policies and assign staff to acknowledge them."
                    : data.policyAckCoveragePercent === 100
                    ? "All policy acknowledgments are complete."
                    : `${data.policyAcksCompleted} of ${data.policyAcksRequired} acknowledgments completed.${data.policyAcksOverdue > 0 ? ` ${data.policyAcksOverdue} overdue.` : ""}`
                  }</p>
                </TooltipContent>
              </Tooltip>
            </div>
          </CardContent>
        </Card>
      </div>

      {data.topIssues.length > 0 && (
        <div data-testid="section-fix-first">
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <FileWarning className="h-5 w-5 text-muted-foreground" />
            Fix First
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.topIssues.map((issue, i) => (
              <Card key={i} data-testid={`card-top-issue-${i}`}>
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    {severityBadge(issue.severity)}
                    <span className="text-xs text-muted-foreground">{issue.count > 0 ? `${issue.count} item${issue.count > 1 ? "s" : ""}` : ""}</span>
                  </div>
                  <div>
                    <p className="font-medium text-sm leading-snug">{issue.title}</p>
                    <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{issue.description}</p>
                  </div>
                  {issue.tooltipSteps && issue.tooltipSteps.length > 0 && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button className="text-xs text-muted-foreground flex items-center gap-1 hover-elevate rounded-md px-1.5 py-0.5" data-testid={`button-how-to-fix-${i}`}>
                          <Info className="h-3 w-3" /> How to fix
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="max-w-xs">
                        <ol className="space-y-0.5 text-xs list-decimal list-inside">
                          {issue.tooltipSteps.map((step, si) => (
                            <li key={si}>{step}</li>
                          ))}
                        </ol>
                      </TooltipContent>
                    </Tooltip>
                  )}
                  <Link href={issue.href}>
                    <Button size="sm" className="w-full mt-1" data-testid={`button-resolve-${i}`}>
                      {issue.ctaLabel}
                      <ArrowRight className="ml-1 h-3 w-3" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {data.topIssues.length === 0 && (
        <Card data-testid="card-all-clear">
          <CardContent className="flex flex-col items-center justify-center py-8 gap-2">
            <ShieldCheck className="h-10 w-10 text-green-500" />
            <p className="font-semibold">All Clear</p>
            <p className="text-sm text-muted-foreground text-center max-w-md">
              No critical or high-priority issues detected. Your practice is maintaining good compliance posture.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {data.riskFactors.length > 0 && (
          <Card data-testid="card-risk-factors">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-muted-foreground" />
                <h3 className="font-semibold">Risk Factors</h3>
              </div>
              <p className="text-sm text-muted-foreground">Documentation gaps that increase audit exposure</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {criticalRisks.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">Critical</p>
                  {criticalRisks.map((rf, i) => (
                    <div key={`c-${i}`} className="flex items-center justify-between gap-3 rounded-md border border-red-500/20 bg-red-500/5 p-3" data-testid={`risk-critical-${i}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        <CircleAlert className="h-4 w-4 shrink-0 text-red-500" />
                        <span className="text-sm truncate">{rf.title}</span>
                      </div>
                      <Link href={rf.href}>
                        <Button size="sm" variant="outline" data-testid={`button-risk-cta-c-${i}`}>
                          {rf.ctaLabel}
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
              {highRisks.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-orange-600 dark:text-orange-400">High</p>
                  {highRisks.map((rf, i) => (
                    <div key={`h-${i}`} className="flex items-center justify-between gap-3 rounded-md border border-orange-500/20 bg-orange-500/5 p-3" data-testid={`risk-high-${i}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-orange-500" />
                        <span className="text-sm truncate">{rf.title}</span>
                      </div>
                      <Link href={rf.href}>
                        <Button size="sm" variant="outline" data-testid={`button-risk-cta-h-${i}`}>
                          {rf.ctaLabel}
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
              {mediumRisks.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Medium</p>
                  {mediumRisks.map((rf, i) => (
                    <div key={`m-${i}`} className="flex items-center justify-between gap-3 rounded-md border p-3" data-testid={`risk-medium-${i}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        <Shield className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="text-sm truncate">{rf.title}</span>
                      </div>
                      <Link href={rf.href}>
                        <Button size="sm" variant="outline" data-testid={`button-risk-cta-m-${i}`}>
                          {rf.ctaLabel}
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card data-testid="card-recent-activity">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-muted-foreground" />
                <h3 className="font-semibold">Recent Activity</h3>
              </div>
              <Link href="/app/audit-log">
                <Button variant="ghost" size="sm" data-testid="button-view-all-activity">
                  View all
                  <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No recent activity</p>
            ) : (
              <ul className="space-y-3">
                {data.recentActivity.map((event, i) => (
                  <li key={i} className="flex items-center justify-between gap-4 text-sm" data-testid={`activity-item-${i}`}>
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
    </div>
  );
}

function StaffDashboardView({ data, userName }: { data: StaffDashboard; userName: string }) {
  const subtitle = data.orgName
    ? data.jobFunction
      ? `${data.jobFunction} at ${data.orgName}`
      : data.orgName
    : "";

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-dashboard-title">Welcome Back, {userName}</h1>
        {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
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
        <Card data-testid="card-my-assignments">
          <CardContent className="p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm text-muted-foreground">Assignments</p>
                <p className="mt-1 text-3xl font-bold">{data.totalAssignments}</p>
                <p className="text-xs text-muted-foreground">{data.completedAssignments} completed</p>
              </div>
              <ClipboardList className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-overdue">
          <CardContent className="p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm text-muted-foreground">Overdue</p>
                <p className={`mt-1 text-3xl font-bold ${data.overdueAssignments > 0 ? "text-red-600 dark:text-red-400" : ""}`}>{data.overdueAssignments}</p>
                <p className="text-xs text-muted-foreground">items need attention</p>
              </div>
              <AlertTriangle className={`h-5 w-5 ${data.overdueAssignments > 0 ? "text-red-500" : "text-muted-foreground"}`} />
            </div>
          </CardContent>
        </Card>
      </div>

      {data.myAssignments && data.myAssignments.length > 0 && (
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

      {data.riskFactors.length > 0 && (
        <Card data-testid="card-action-items">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <div>
              <h3 className="font-semibold">Action Items</h3>
              <p className="text-sm text-muted-foreground">Items requiring your attention</p>
            </div>
            <Shield className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="pt-2">
            <ul className="space-y-3">
              {data.riskFactors.map((factor, i) => (
                <li key={i} className="flex items-start gap-3 text-sm">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-yellow-500" />
                  <span>{factor}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {data.riskFactors.length === 0 && data.totalAssignments > 0 && (
        <Card data-testid="card-all-caught-up">
          <CardContent className="flex flex-col items-center justify-center py-8 gap-2">
            <CheckCircle className="h-10 w-10 text-green-500" />
            <p className="font-semibold">All Caught Up</p>
            <p className="text-sm text-muted-foreground">No pending items. Great job!</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<DashboardData>({
    queryKey: ["/api/dashboard"],
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-48 lg:col-span-2" />
        </div>
        <Skeleton className="h-6 w-32" />
        <div className="grid gap-3 sm:grid-cols-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  if (data.isAdmin) {
    return <AdminDashboardView data={data as AdminDashboard} userName={user?.name || ""} />;
  }

  return <StaffDashboardView data={data as StaffDashboard} userName={user?.name || ""} />;
}
