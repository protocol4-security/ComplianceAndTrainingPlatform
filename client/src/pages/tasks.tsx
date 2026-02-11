import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ClipboardCheck,
  CheckCircle,
  AlertTriangle,
  Clock,
  ArrowRight,
  Shield,
  Filter,
} from "lucide-react";
import { useState } from "react";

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

function statusBadge(status: string) {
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

export default function TasksPage() {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear.toString());
  const [filterTrack, setFilterTrack] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  const { data, isLoading } = useQuery<TasksData>({
    queryKey: ["/api/tasks", { year: selectedYear }],
    queryFn: async () => {
      const res = await fetch(`/api/tasks?year=${selectedYear}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch tasks");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!data) return null;

  const filteredTasks = data.tasks.filter((t) => {
    if (filterTrack !== "all" && t.track !== filterTrack) return false;
    if (filterStatus !== "all" && t.status !== filterStatus) return false;
    return true;
  });

  const tracks = Array.from(new Set(data.tasks.map((t) => t.track))).sort();
  const completionPercent = data.summary.total > 0
    ? Math.round((data.summary.completed / data.summary.total) * 100)
    : 0;

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-tasks-title">
            Compliance Tasks
          </h1>
          <p className="text-muted-foreground">
            Track and complete your annual compliance requirements
          </p>
        </div>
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card data-testid="card-total-tasks">
          <CardContent className="p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm text-muted-foreground">Total Tasks</p>
                <p className="mt-1 text-3xl font-bold">{data.summary.total}</p>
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
                  {data.summary.completed}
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
                  {data.summary.inProgress}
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
                  {data.summary.overdue}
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
                    {statusBadge(task.status)}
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
    </div>
  );
}
