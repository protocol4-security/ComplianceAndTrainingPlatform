import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ClipboardCheck,
  CheckCircle,
  AlertTriangle,
  Clock,
  ArrowRight,
  Shield,
  Filter,
  FileText,
  Plus,
  Eye,
  Search,
  BookOpen,
  Import,
  XCircle,
  CheckCircle2,
  Users,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MINIMUM_REQUIRED_POLICIES } from "@shared/policy-requirements";

const CATEGORIES = [
  { value: "HIPAA_PRIVACY", label: "HIPAA - Privacy Policy" },
  { value: "HIPAA_SECURITY", label: "HIPAA - Security Policy" },
  { value: "WORKFORCE_SECURITY", label: "HIPAA - Workforce Security & Access Control" },
  { value: "INCIDENT_RESPONSE", label: "Incident Response" },
  { value: "SANCTIONS", label: "Sanctions Policy" },
  { value: "DATA_BACKUP_DR", label: "Data Backup & Disaster Recovery" },
  { value: "BAA_PROCESS", label: "Business Associate (BAA) Process" },
  { value: "AUP", label: "Acceptable Use Policy" },
  { value: "OSHA_EXPOSURE_CONTROL", label: "OSHA - Exposure Control" },
  { value: "OSHA_HAZCOM", label: "OSHA - Hazard Communication" },
  { value: "OSHA_INFECTION_CONTROL", label: "OSHA - Infection Control" },
  { value: "OSHA_TRAINING", label: "OSHA - Training Policy" },
  { value: "EMERGENCY_ACTION_PLAN", label: "Emergency Action Plan" },
  { value: "OTHER", label: "Other" },
] as const;

function getCategoryLabel(category: string) {
  return CATEGORIES.find((c) => c.value === category)?.label || category;
}

interface TaskInstance {
  id: string;
  orgId: string;
  templateId: string;
  year: number;
  status: string;
  dueDate: string | null;
  completedAt: string | null;
  completedByName: string | null;
  notes: string | null;
  title: string;
  description: string;
  track: string;
  riskWeight: number;
  totalChecklist: number;
  completedChecklist: number;
}

interface TasksData {
  tasks: TaskInstance[];
  summary: {
    total: number;
    completed: number;
    overdue: number;
    inProgress: number;
    notStarted: number;
    year: number;
  };
}

interface ComplianceDoc {
  id: string;
  title: string;
  category: string;
  description: string | null;
  status: string;
  sourceTemplateId: string | null;
  requirementKey?: string | null;
  createdAt: string;
  updatedAt: string;
  versions?: Array<{
    id: string;
    versionNumber: number;
    publishedAt: string | null;
    createdAt: string;
  }>;
}

interface PolicyTemplate {
  id: string;
  title: string;
  category: string;
  description: string | null;
  status: string;
  requirementKey?: string | null;
}

function taskStatusBadge(status: string) {
  switch (status) {
    case "COMPLETED":
      return <Badge variant="default" data-testid="badge-completed">Completed</Badge>;
    case "OVERDUE":
      return <Badge variant="destructive" data-testid="badge-overdue">Overdue</Badge>;
    case "IN_PROGRESS":
      return <Badge variant="secondary" data-testid="badge-in-progress">In Progress</Badge>;
    default:
      return <Badge variant="outline" data-testid="badge-not-started">Not Started</Badge>;
  }
}

function trackBadge(track: string) {
  return <Badge variant="outline" data-testid={`badge-track-${track.toLowerCase()}`}>{track}</Badge>;
}

function docStatusBadge(status: string) {
  switch (status) {
    case "PUBLISHED":
      return (
        <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 no-default-hover-elevate no-default-active-elevate" data-testid="badge-published">
          Published
        </Badge>
      );
    case "ARCHIVED":
      return <Badge variant="outline" className="text-muted-foreground" data-testid="badge-archived">Archived</Badge>;
    default:
      return <Badge variant="secondary" data-testid="badge-draft">Draft</Badge>;
  }
}

interface AckTrackerPendingDoc {
  assignmentId: string;
  documentVersionId: string;
  documentTitle: string;
  documentCategory: string;
  versionNumber: number;
  status: string;
  dueAt: string | null;
  isOverdue: boolean;
}

interface AckTrackerUser {
  userId: string;
  userName: string;
  email: string;
  role: string;
  jobFunction: string | null;
  totalAssigned: number;
  acknowledgedCount: number;
  pendingCount: number;
  overdueCount: number;
  pendingDocs: AckTrackerPendingDoc[];
}

interface AckTrackerData {
  tracker: AckTrackerUser[];
  summary: {
    totalStaff: number;
    staffWithPending: number;
    totalPending: number;
    totalOverdue: number;
  };
}

function AcknowledgementTracker() {
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [ackSearch, setAckSearch] = useState("");

  const { data, isLoading } = useQuery<AckTrackerData>({
    queryKey: ["/api/doc-assignments/ack-tracker"],
  });

  if (isLoading) {
    return (
      <Card data-testid="card-ack-tracker">
        <CardHeader className="pb-2">
          <p className="font-semibold">Acknowledgement Tracker</p>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-12" />)}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const filtered = data.tracker.filter(u =>
    ackSearch === "" ||
    u.userName.toLowerCase().includes(ackSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(ackSearch.toLowerCase())
  );

  return (
    <Card data-testid="card-ack-tracker">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <div>
          <p className="font-semibold" data-testid="text-ack-tracker-title">Acknowledgement Tracker</p>
          <p className="text-sm text-muted-foreground">
            {data.summary.staffWithPending > 0
              ? `${data.summary.staffWithPending} staff member${data.summary.staffWithPending !== 1 ? "s" : ""} with pending acknowledgements`
              : "All staff are up to date on acknowledgements"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data.summary.totalOverdue > 0 && (
            <Badge variant="destructive" data-testid="badge-ack-overdue-count">
              {data.summary.totalOverdue} overdue
            </Badge>
          )}
          <Badge variant={data.summary.staffWithPending === 0 ? "default" : "secondary"} data-testid="badge-ack-pending-count">
            {data.summary.totalPending} pending
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {data.tracker.length > 0 && (
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search staff..."
              value={ackSearch}
              onChange={(e) => setAckSearch(e.target.value)}
              className="pl-9"
              data-testid="input-ack-tracker-search"
            />
          </div>
        )}

        {data.tracker.length === 0 ? (
          <div className="flex flex-col items-center py-8">
            <CheckCircle className="h-8 w-8 text-green-600 dark:text-green-400 mb-2" />
            <p className="text-sm text-muted-foreground">All staff have acknowledged their assigned policies.</p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No staff match your search.</p>
        ) : (
          <div className="space-y-1">
            {filtered.map(member => {
              const isExpanded = expandedUserId === member.userId;
              return (
                <div key={member.userId} data-testid={`ack-tracker-row-${member.userId}`}>
                  <div
                    className="flex items-center justify-between gap-2 p-2 rounded-md cursor-pointer hover-elevate"
                    onClick={() => setExpandedUserId(isExpanded ? null : member.userId)}
                    data-testid={`button-expand-ack-${member.userId}`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate" data-testid={`text-ack-name-${member.userId}`}>
                          {member.userName}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {member.overdueCount > 0 && (
                        <Badge variant="destructive" className="text-xs">
                          {member.overdueCount} overdue
                        </Badge>
                      )}
                      <Badge variant="secondary" className="text-xs" data-testid={`badge-ack-pending-${member.userId}`}>
                        {member.pendingCount} pending
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {member.acknowledgedCount}/{member.totalAssigned}
                      </span>
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="ml-6 mt-1 mb-2" data-testid={`ack-detail-${member.userId}`}>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Policy</TableHead>
                            <TableHead>Version</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Due</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {member.pendingDocs.map(doc => (
                            <TableRow key={doc.assignmentId} data-testid={`ack-doc-row-${doc.assignmentId}`}>
                              <TableCell className="font-medium text-sm">{doc.documentTitle}</TableCell>
                              <TableCell><Badge variant="outline" className="text-xs">v{doc.versionNumber}</Badge></TableCell>
                              <TableCell>
                                {doc.isOverdue ? (
                                  <Badge variant="destructive" className="text-xs">Overdue</Badge>
                                ) : (
                                  <Badge variant="secondary" className="text-xs">Pending</Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {doc.dueAt ? new Date(doc.dueAt).toLocaleDateString() : "No deadline"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const newDocSchema = z.object({
  title: z.string().min(1, "Title is required"),
  category: z.string().min(1, "Category is required"),
  description: z.string().optional(),
});

type NewDocForm = z.infer<typeof newDocSchema>;

export default function ComplianceTrackerPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const initialTab = new URLSearchParams(window.location.search).get("tab") || "tasks";
  const [activeTab, setActiveTab] = useState(
    ["tasks", "policies", "templates"].includes(initialTab) ? initialTab : "tasks"
  );

  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear.toString());
  const [filterTrack, setFilterTrack] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showNewDocDialog, setShowNewDocDialog] = useState(false);

  const isAdmin =
    user?.role === "OWNER" ||
    user?.role === "OFFICE_ADMIN" ||
    user?.role === "COMPLIANCE_OFFICER";

  const { data: tasksData, isLoading: tasksLoading } = useQuery<TasksData>({
    queryKey: ["/api/tasks", { year: selectedYear }],
    queryFn: async () => {
      const res = await fetch(`/api/tasks?year=${selectedYear}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tasks");
      return res.json();
    },
  });

  const { data: docs, isLoading: docsLoading } = useQuery<ComplianceDoc[]>({
    queryKey: ["/api/compliance-docs"],
  });

  const { data: templates, isLoading: templatesLoading } = useQuery<PolicyTemplate[]>({
    queryKey: ["/api/policy-templates"],
    enabled: isAdmin,
  });

  const form = useForm<NewDocForm>({
    resolver: zodResolver(newDocSchema),
    defaultValues: { title: "", category: "", description: "" },
  });

  const createDocMutation = useMutation({
    mutationFn: async (values: NewDocForm) => {
      const res = await apiRequest("POST", "/api/compliance-docs", values);
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      toast({ title: "Document created" });
      setShowNewDocDialog(false);
      form.reset();
      navigate(`/app/docs/${data.id}`);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const importTemplateMutation = useMutation({
    mutationFn: async (templateId: string) => {
      const res = await apiRequest("POST", `/api/policy-templates/${templateId}/import`);
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      toast({ title: "Policy created from template" });
      navigate(`/app/docs/${data.id}`);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const filteredTasks = (tasksData?.tasks || []).filter((t) => {
    if (filterTrack !== "all" && t.track !== filterTrack) return false;
    if (filterStatus !== "all" && t.status !== filterStatus) return false;
    return true;
  });

  const tracks = Array.from(new Set((tasksData?.tasks || []).map((t) => t.track))).sort();
  const completionPercent = tasksData?.summary?.total
    ? Math.round((tasksData.summary.completed / tasksData.summary.total) * 100)
    : 0;

  const filteredDocs = (docs || []).filter((doc) => {
    if (search && !doc.title.toLowerCase().includes(search.toLowerCase())) return false;
    if (categoryFilter !== "all" && doc.category !== categoryFilter) return false;
    return true;
  });

  const publishedDocs = (docs || []).filter((d) => d.status === "PUBLISHED");
  const satisfiedKeys = new Set(
    publishedDocs
      .filter((d) => d.requirementKey)
      .map((d) => d.requirementKey!)
  );

  const requiredKeys = new Set(MINIMUM_REQUIRED_POLICIES.map((p) => p.key));
  const templateSourceIds = new Set(
    (docs || [])
      .filter((d) => d.sourceTemplateId)
      .map((d) => d.sourceTemplateId!)
  );

  const hipaaRequirements = MINIMUM_REQUIRED_POLICIES.filter((p) => p.framework === "HIPAA");
  const oshaRequirements = MINIMUM_REQUIRED_POLICIES.filter((p) => p.framework === "OSHA");
  const satisfiedCount = MINIMUM_REQUIRED_POLICIES.filter((p) => satisfiedKeys.has(p.key)).length;

  return (
    <div className="space-y-6 p-6" data-testid="page-compliance-tracker">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-compliance-tracker-title">
            Compliance Tracker
          </h1>
          <p className="text-muted-foreground" data-testid="text-compliance-tracker-subtitle">
            Manage tasks, policies, and templates in one place
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} data-testid="tabs-compliance">
        <TabsList>
          <TabsTrigger value="tasks" data-testid="tab-tasks">Tasks</TabsTrigger>
          <TabsTrigger value="policies" data-testid="tab-policies">Policies</TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="templates" data-testid="tab-templates">Templates</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="tasks" className="space-y-6 mt-4">
          <div className="flex items-center justify-end gap-4 flex-wrap">
            <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger className="w-32" data-testid="select-year">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                  <SelectItem key={y} value={y.toString()} data-testid={`option-year-${y}`}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {tasksLoading ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}
              </div>
              <Skeleton className="h-96" />
            </div>
          ) : tasksData ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card data-testid="card-total-tasks">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm text-muted-foreground">Total Tasks</p>
                        <p className="mt-1 text-3xl font-bold">{tasksData.summary.total}</p>
                      </div>
                      <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
                    </div>
                  </CardContent>
                </Card>

                <Card data-testid="card-completed-tasks">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <p className="text-sm text-muted-foreground">Completed</p>
                        <p className="mt-1 text-3xl font-bold text-green-600 dark:text-green-400">
                          {tasksData.summary.completed}
                        </p>
                        <Progress value={completionPercent} className="mt-2 h-2" />
                      </div>
                      <CheckCircle className="h-5 w-5 text-green-500" />
                    </div>
                  </CardContent>
                </Card>

                <Card data-testid="card-in-progress-tasks">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm text-muted-foreground">In Progress</p>
                        <p className="mt-1 text-3xl font-bold text-blue-600 dark:text-blue-400">
                          {tasksData.summary.inProgress}
                        </p>
                      </div>
                      <Clock className="h-5 w-5 text-blue-500" />
                    </div>
                  </CardContent>
                </Card>

                <Card data-testid="card-overdue-tasks">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm text-muted-foreground">Overdue</p>
                        <p className="mt-1 text-3xl font-bold text-red-600 dark:text-red-400">
                          {tasksData.summary.overdue}
                        </p>
                      </div>
                      <AlertTriangle className="h-5 w-5 text-red-500" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <Select value={filterTrack} onValueChange={setFilterTrack}>
                  <SelectTrigger className="w-36" data-testid="select-filter-track">
                    <SelectValue placeholder="All Tracks" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Tracks</SelectItem>
                    {tracks.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="w-40" data-testid="select-filter-status">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="NOT_STARTED">Not Started</SelectItem>
                    <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                    <SelectItem value="COMPLETED">Completed</SelectItem>
                    <SelectItem value="OVERDUE">Overdue</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                {filteredTasks.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <ClipboardCheck className="mb-3 h-10 w-10 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">No tasks match your filters</p>
                    </CardContent>
                  </Card>
                ) : (
                  filteredTasks.map((task) => (
                    <Card key={task.id} className="hover-elevate" data-testid={`card-task-${task.id}`}>
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between gap-4 flex-wrap">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <Shield className="h-5 w-5 shrink-0 text-muted-foreground" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-medium" data-testid={`text-task-title-${task.id}`}>
                                  {task.title}
                                </p>
                                {trackBadge(task.track)}
                              </div>
                              <p className="text-sm text-muted-foreground truncate mt-0.5">
                                {task.description}
                              </p>
                              <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground flex-wrap">
                                {task.dueDate && (
                                  <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                                )}
                                <span>
                                  Checklist: {task.completedChecklist}/{task.totalChecklist}
                                </span>
                                {task.completedByName && (
                                  <span>Completed by: {task.completedByName}</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="w-24">
                              <Progress
                                value={task.totalChecklist > 0 ? (task.completedChecklist / task.totalChecklist) * 100 : 0}
                                className="h-2"
                              />
                            </div>
                            {taskStatusBadge(task.status)}
                            <Link href={`/app/tasks/${task.id}`}>
                              <Button size="sm" variant="ghost" data-testid={`button-view-task-${task.id}`}>
                                <ArrowRight className="h-4 w-4" />
                              </Button>
                            </Link>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="policies" className="space-y-6 mt-4">
          <div className={`grid gap-4 ${isAdmin ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}>
          <Card data-testid="card-required-policies-checklist">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <div>
                <p className="font-semibold" data-testid="text-checklist-title">Required Policies Checklist</p>
                <p className="text-sm text-muted-foreground">
                  {satisfiedCount} of {MINIMUM_REQUIRED_POLICIES.length} required policies satisfied
                </p>
              </div>
              <Badge variant={satisfiedCount === MINIMUM_REQUIRED_POLICIES.length ? "default" : "destructive"} data-testid="badge-checklist-progress">
                {satisfiedCount}/{MINIMUM_REQUIRED_POLICIES.length}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-sm font-medium mb-2" data-testid="text-framework-hipaa">HIPAA</p>
                <div className="space-y-1.5">
                  {hipaaRequirements.map((req) => {
                    const isSatisfied = satisfiedKeys.has(req.key);
                    return (
                      <div key={req.key} className="flex items-center gap-2" data-testid={`checklist-item-${req.key}`}>
                        {isSatisfied ? (
                          <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className={`text-sm ${isSatisfied ? "text-muted-foreground" : ""}`} data-testid={`text-req-title-${req.key}`}>
                              {req.title}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="max-w-xs">
                            <p className="text-xs">{req.description}</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="text-sm font-medium mb-2" data-testid="text-framework-osha">OSHA</p>
                <div className="space-y-1.5">
                  {oshaRequirements.map((req) => {
                    const isSatisfied = satisfiedKeys.has(req.key);
                    return (
                      <div key={req.key} className="flex items-center gap-2" data-testid={`checklist-item-${req.key}`}>
                        {isSatisfied ? (
                          <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className={`text-sm ${isSatisfied ? "text-muted-foreground" : ""}`} data-testid={`text-req-title-${req.key}`}>
                              {req.title}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="max-w-xs">
                            <p className="text-xs">{req.description}</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {isAdmin && <AcknowledgementTracker />}
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search documents..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                  data-testid="input-search-docs"
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-52" data-testid="select-category-filter">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {isAdmin && (
              <Button onClick={() => setShowNewDocDialog(true)} data-testid="button-new-doc">
                <Plus className="h-4 w-4 mr-2" />
                New Document
              </Button>
            )}
          </div>

          {docsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20" />
              ))}
            </div>
          ) : filteredDocs.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <FileText className="mb-3 h-10 w-10 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {docs?.length === 0
                    ? "No compliance documents yet. Create your first document or import from a template."
                    : "No documents match your filters."}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {filteredDocs.map((doc) => {
                const latestVersion = doc.versions?.length
                  ? doc.versions.reduce((a, b) =>
                      a.versionNumber > b.versionNumber ? a : b
                    )
                  : null;
                const publishedDate = latestVersion?.publishedAt
                  ? new Date(latestVersion.publishedAt).toLocaleDateString()
                  : null;

                return (
                  <Card
                    key={doc.id}
                    className="hover-elevate cursor-pointer"
                    data-testid={`card-doc-${doc.id}`}
                    onClick={() => navigate(`/app/docs/${doc.id}`)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium" data-testid={`text-doc-title-${doc.id}`}>
                                {doc.title}
                              </p>
                              <Badge variant="outline" data-testid={`badge-category-${doc.id}`}>
                                {getCategoryLabel(doc.category)}
                              </Badge>
                            </div>
                            {doc.description && (
                              <p className="text-sm text-muted-foreground truncate mt-0.5">
                                {doc.description}
                              </p>
                            )}
                            <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground flex-wrap">
                              {latestVersion && (
                                <span data-testid={`text-version-${doc.id}`}>
                                  v{latestVersion.versionNumber}
                                </span>
                              )}
                              {publishedDate && (
                                <span data-testid={`text-published-${doc.id}`}>
                                  Published: {publishedDate}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {docStatusBadge(doc.status)}
                          <Link href={`/app/docs/${doc.id}`} onClick={(e) => e.stopPropagation()}>
                            <Button size="sm" variant="ghost" data-testid={`button-view-doc-${doc.id}`}>
                              <Eye className="h-4 w-4 mr-1" />
                              View
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

        </TabsContent>

        {isAdmin && (
          <TabsContent value="templates" className="space-y-4 mt-4">
            <div className="rounded-md border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800 dark:text-amber-300" data-testid="text-template-disclaimer">
                Templates are provided for convenience and must be reviewed and customized for each practice.
              </p>
            </div>

            {templatesLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-24" />
                ))}
              </div>
            ) : !templates?.length ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <BookOpen className="mb-3 h-10 w-10 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">No policy templates available.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {templates.map((tpl) => {
                  const isRequired = tpl.requirementKey ? requiredKeys.has(tpl.requirementKey) : false;
                  const isAlreadyAdded = templateSourceIds.has(tpl.id);

                  return (
                    <Card key={tpl.id} data-testid={`card-template-${tpl.id}`}>
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between gap-4 flex-wrap">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium" data-testid={`text-template-title-${tpl.id}`}>
                                {tpl.title}
                              </p>
                              <Badge variant="outline">{getCategoryLabel(tpl.category)}</Badge>
                              {isRequired && (
                                <Badge variant="destructive" data-testid={`badge-required-${tpl.id}`}>
                                  Required
                                </Badge>
                              )}
                              {isAlreadyAdded && (
                                <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 no-default-hover-elevate no-default-active-elevate" data-testid={`badge-already-added-${tpl.id}`}>
                                  Already Added
                                </Badge>
                              )}
                            </div>
                            {tpl.description && (
                              <p className="text-sm text-muted-foreground mt-1">
                                {tpl.description}
                              </p>
                            )}
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => importTemplateMutation.mutate(tpl.id)}
                            disabled={importTemplateMutation.isPending}
                            data-testid={`button-import-template-${tpl.id}`}
                          >
                            <Import className="h-4 w-4 mr-1" />
                            Create Office Policy
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>

      <Dialog open={showNewDocDialog} onOpenChange={setShowNewDocDialog}>
        <DialogContent data-testid="dialog-new-doc">
          <DialogHeader>
            <DialogTitle>New Compliance Document</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((values) => createDocMutation.mutate(values))}
              className="space-y-4"
            >
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Policy title" data-testid="input-doc-title" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-doc-category">
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CATEGORIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        placeholder="Brief description of this document"
                        data-testid="input-doc-description"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowNewDocDialog(false)}
                  data-testid="button-cancel-new-doc"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createDocMutation.isPending}
                  data-testid="button-submit-new-doc"
                >
                  Create Document
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}