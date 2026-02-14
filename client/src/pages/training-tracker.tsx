import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Search, Users, CheckCircle, AlertTriangle, Clock, Award, Eye, Loader2, ChevronDown, ChevronRight, BookOpen, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";

interface TrackerModule {
  assignmentId: string;
  moduleId: string;
  moduleTitle: string;
  moduleTrack: string;
  source: string;
  status: string;
  dueDate: string | null;
  hasCertificate: boolean;
}

interface TrackerUser {
  userId: string;
  userName: string;
  email: string;
  role: string;
  jobFunction: string | null;
  total: number;
  completed: number;
  overdue: number;
  inProgress: number;
  notStarted: number;
  completionPercent: number;
  certificateCount: number;
  modules: TrackerModule[];
}

interface TrainingGap {
  userId: string;
  userName: string;
  moduleId: string;
  moduleTitle: string;
  track: string;
}

interface TrackerData {
  tracker: TrackerUser[];
  totalModules: number;
  trainingGaps: TrainingGap[];
}

const statusBadge = (status: string) => {
  switch (status) {
    case "COMPLETED":
      return <Badge variant="default" className="text-xs" data-testid={`badge-status-completed`}><CheckCircle className="mr-1 h-3 w-3" />Completed</Badge>;
    case "OVERDUE":
      return <Badge variant="destructive" className="text-xs" data-testid={`badge-status-overdue`}><AlertTriangle className="mr-1 h-3 w-3" />Overdue</Badge>;
    case "IN_PROGRESS":
      return <Badge variant="secondary" className="text-xs" data-testid={`badge-status-in-progress`}><Clock className="mr-1 h-3 w-3" />In Progress</Badge>;
    default:
      return <Badge variant="outline" className="text-xs" data-testid={`badge-status-not-started`}>Not Started</Badge>;
  }
};

function TrainingGapsList({ gaps, onAssignAll, onAssignOne, isPending }: {
  gaps: TrainingGap[];
  onAssignAll: (items: { userId: string; moduleId: string }[]) => void;
  onAssignOne: (userId: string, moduleId: string) => void;
  isPending: boolean;
}) {
  const byStaff = new Map<string, TrainingGap[]>();
  for (const g of gaps) {
    if (!byStaff.has(g.userId)) byStaff.set(g.userId, []);
    byStaff.get(g.userId)!.push(g);
  }
  return (
    <div className="mt-4 space-y-3" data-testid="container-training-gaps-list">
      {Array.from(byStaff.entries()).map(([userId, staffGaps]) => (
        <div key={userId} className="rounded-md border p-3" data-testid={`gap-staff-${userId}`}>
          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <p className="font-medium text-sm" data-testid={`text-gap-staff-name-${userId}`}>{staffGaps[0].userName}</p>
            <Button
              size="sm"
              variant="default"
              disabled={isPending}
              onClick={() => onAssignAll(staffGaps.map(g => ({ userId: g.userId, moduleId: g.moduleId })))}
              data-testid={`button-assign-all-${userId}`}
            >
              {isPending ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Plus className="mr-1 h-3 w-3" />}
              Assign All ({staffGaps.length})
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {staffGaps.map(g => (
              <Button
                key={g.moduleId}
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={() => onAssignOne(g.userId, g.moduleId)}
                data-testid={`button-assign-module-${userId}-${g.moduleId}`}
              >
                <Plus className="mr-1 h-3 w-3" />
                {g.moduleTitle}
                <span className="ml-1 text-muted-foreground">({g.track})</span>
              </Button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TrainingTrackerPage() {
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<TrackerUser | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === "OWNER" || currentUser?.role === "OFFICE_ADMIN" || currentUser?.role === "COMPLIANCE_OFFICER";
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmUnassign, setConfirmUnassign] = useState<{ assignmentId: string; moduleTitle: string } | null>(null);
  const [gapsExpanded, setGapsExpanded] = useState(true);

  const unassignMutation = useMutation({
    mutationFn: async (assignmentId: string) => {
      setDeletingId(assignmentId);
      await apiRequest("DELETE", `/api/assignments/${assignmentId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      if (selectedUser) {
        setSelectedUser(prev => prev ? { ...prev, modules: prev.modules.filter(m => m.assignmentId !== deletingId) } : null);
      }
      toast({ title: "Training unassigned" });
      setDeletingId(null);
      setConfirmUnassign(null);
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to unassign", description: err.message });
      setDeletingId(null);
      setConfirmUnassign(null);
    },
  });

  const assignGapMutation = useMutation({
    mutationFn: async (items: { userId: string; moduleId: string }[]) => {
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      let assigned = 0;
      let failed = 0;
      for (const item of items) {
        try {
          await apiRequest("POST", "/api/assignments", { moduleTemplateId: item.moduleId, userIds: [item.userId], dueDate });
          assigned++;
        } catch {
          failed++;
        }
      }
      return { assigned, failed };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      if (result.failed > 0) {
        toast({ title: `Assigned ${result.assigned} training${result.assigned !== 1 ? "s" : ""}, ${result.failed} skipped` });
      } else {
        toast({ title: `${result.assigned} training${result.assigned !== 1 ? "s" : ""} assigned successfully` });
      }
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to assign training", description: err.message });
    },
  });

  const { data, isLoading } = useQuery<TrackerData>({ queryKey: ["/api/training/tracker"] });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  const tracker = data?.tracker || [];
  const totalModules = data?.totalModules || 0;

  const filtered = tracker.filter(
    (u) =>
      u.userName.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.jobFunction || "").toLowerCase().includes(search.toLowerCase())
  );

  const totalAssigned = tracker.reduce((sum, u) => sum + u.total, 0);
  const totalCompleted = tracker.reduce((sum, u) => sum + u.completed, 0);
  const totalOverdue = tracker.reduce((sum, u) => sum + u.overdue, 0);
  const overallCompletion = totalAssigned > 0 ? Math.round((totalCompleted / totalAssigned) * 100) : 0;

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-tracker-title">Training Tracker</h1>
        <p className="text-muted-foreground">Monitor staff training progress across all modules</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Users className="h-8 w-8 text-muted-foreground" />
            <div>
              <p className="text-2xl font-bold" data-testid="text-total-staff">{tracker.length}</p>
              <p className="text-xs text-muted-foreground">Active Staff</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <CheckCircle className="h-8 w-8 text-green-600 dark:text-green-400" />
            <div>
              <p className="text-2xl font-bold" data-testid="text-completion-rate">{overallCompletion}%</p>
              <p className="text-xs text-muted-foreground">Overall Completion</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Award className="h-8 w-8 text-blue-600 dark:text-blue-400" />
            <div>
              <p className="text-2xl font-bold" data-testid="text-total-completed">{totalCompleted}/{totalAssigned}</p>
              <p className="text-xs text-muted-foreground">Trainings Completed</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <AlertTriangle className="h-8 w-8 text-red-600 dark:text-red-400" />
            <div>
              <p className="text-2xl font-bold" data-testid="text-total-overdue">{totalOverdue}</p>
              <p className="text-xs text-muted-foreground">Overdue</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search by name, email, or job function..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
          data-testid="input-tracker-search"
        />
      </div>

      {(data?.trainingGaps?.length ?? 0) > 0 && (
        <Card data-testid="card-training-gaps">
          <CardContent className="p-4">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 cursor-pointer rounded-md p-1 hover-elevate"
              onClick={() => setGapsExpanded(!gapsExpanded)}
              data-testid="button-toggle-training-gaps"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="font-semibold" data-testid="text-gaps-title">
                    {data!.trainingGaps.length} Unassigned Training{data!.trainingGaps.length !== 1 ? "s" : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Staff members need these modules assigned to maintain compliance
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" data-testid="badge-gap-count">{data!.trainingGaps.length} gaps</Badge>
                {gapsExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </div>
            </button>
            {gapsExpanded && <TrainingGapsList
              gaps={data!.trainingGaps}
              isPending={assignGapMutation.isPending}
              onAssignAll={(items) => assignGapMutation.mutate(items)}
              onAssignOne={(userId, moduleId) => assignGapMutation.mutate([{ userId, moduleId }])}
            />}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Overdue</TableHead>
                <TableHead>Certificates</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    {search ? "No staff found matching your search" : "No active staff members"}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((user) => (
                  <TableRow key={user.userId} data-testid={`row-tracker-${user.userId}`}>
                    <TableCell>
                      <div>
                        <p className="font-medium" data-testid={`text-tracker-name-${user.userId}`}>{user.userName}</p>
                        <p className="text-xs text-muted-foreground">{user.email}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <Badge variant="outline" className="text-xs w-fit">{user.role.replace("_", " ")}</Badge>
                        {user.jobFunction && (
                          <span className="text-xs text-muted-foreground">{user.jobFunction}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span data-testid={`text-tracker-assigned-${user.userId}`}>{user.total}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 min-w-[120px]">
                        <Progress value={user.completionPercent} className="h-2 flex-1" />
                        <span className="text-xs font-medium whitespace-nowrap" data-testid={`text-tracker-progress-${user.userId}`}>
                          {user.completed}/{user.total}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {user.overdue > 0 ? (
                        <Badge variant="destructive" className="text-xs" data-testid={`badge-tracker-overdue-${user.userId}`}>{user.overdue}</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="text-sm" data-testid={`text-tracker-certs-${user.userId}`}>{user.certificateCount}</span>
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setSelectedUser(user)}
                        data-testid={`button-view-details-${user.userId}`}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!selectedUser} onOpenChange={(open) => !open && setSelectedUser(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle data-testid="text-detail-title">{selectedUser?.userName} - Training Details</DialogTitle>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="text-sm">
                  <span className="text-muted-foreground">Completion: </span>
                  <span className="font-semibold">{selectedUser.completionPercent}%</span>
                </div>
                <div className="text-sm">
                  <span className="text-muted-foreground">Certificates: </span>
                  <span className="font-semibold">{selectedUser.certificateCount}</span>
                </div>
              </div>
              <Progress value={selectedUser.completionPercent} className="h-2" />

              {selectedUser.modules.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">No training assigned yet</p>
              ) : (
                <div className="max-h-[60vh] space-y-2 overflow-y-auto">
                  {selectedUser.modules.map((mod) => (
                    <div
                      key={mod.assignmentId}
                      className="flex items-center justify-between gap-2 rounded-md border p-3"
                      data-testid={`detail-module-${mod.moduleId}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{mod.moduleTitle}</p>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">{mod.moduleTrack || mod.source}</Badge>
                          {mod.dueDate && mod.status !== "COMPLETED" && (
                            <span className="text-xs text-muted-foreground">
                              Due {new Date(mod.dueDate).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {mod.hasCertificate && <Award className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                        {statusBadge(mod.status)}
                        {isAdmin && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmUnassign({ assignmentId: mod.assignmentId, moduleTitle: mod.moduleTitle })}
                            disabled={unassignMutation.isPending && deletingId === mod.assignmentId}
                            data-testid={`button-unassign-${mod.assignmentId}`}
                          >
                            {unassignMutation.isPending && deletingId === mod.assignmentId ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : null}
                            Unassign
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmUnassign} onOpenChange={(open) => { if (!open) setConfirmUnassign(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Unassign Training</DialogTitle>
            <DialogDescription>This action cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <p className="text-sm">
                Are you sure you want to unassign <span className="font-semibold">{confirmUnassign?.moduleTitle}</span>? Any progress the staff member has made on this training will be lost. This action cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmUnassign(null)} data-testid="button-cancel-unassign">
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => { if (confirmUnassign) unassignMutation.mutate(confirmUnassign.assignmentId); }}
                disabled={unassignMutation.isPending}
                data-testid="button-confirm-unassign"
              >
                {unassignMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                Unassign Training
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
