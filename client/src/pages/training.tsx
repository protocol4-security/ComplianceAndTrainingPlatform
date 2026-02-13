import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen, Clock, ArrowRight, Loader2, Send, Users, CheckCircle, Pencil, UserPlus } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import type { ModuleTemplate, User } from "@shared/schema";

interface MyTraining {
  id: string;
  moduleId: string;
  moduleTitle: string;
  moduleTrack: string;
  estMinutes: number;
  version: number;
  status: string;
  dueDate: string | null;
}

interface TrackLabel {
  id: string;
  name: string;
}

const BUILT_IN_TRACK_ORDER = ["HIPAA", "OSHA", "CUSTOM"];

function getTrackTabs(modules: ModuleTemplate[] | undefined, trackLabels: TrackLabel[] | undefined): string[] {
  const trackSet = new Set<string>();
  modules?.forEach((m) => {
    const track = m.moduleTrack || m.track || "CUSTOM";
    trackSet.add(track);
  });
  trackLabels?.forEach((t) => trackSet.add(t.name));
  trackSet.add("HIPAA");
  trackSet.add("OSHA");

  const tracks = Array.from(trackSet);
  tracks.sort((a, b) => {
    const ai = BUILT_IN_TRACK_ORDER.indexOf(a);
    const bi = BUILT_IN_TRACK_ORDER.indexOf(b);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.localeCompare(b);
  });
  return tracks;
}

function getModulesForTrack(modules: ModuleTemplate[] | undefined, track: string): ModuleTemplate[] {
  if (!modules) return [];
  return modules.filter((m) => {
    const mt = m.moduleTrack || m.track || "CUSTOM";
    return mt === track;
  });
}

export default function TrainingPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<"office" | "role" | "users">("office");
  const [assignContentType, setAssignContentType] = useState<"module" | "track">("module");
  const [assignStep, setAssignStep] = useState<"select" | "confirm">("select");
  const [assignModuleId, setAssignModuleId] = useState("");
  const [assignTrack, setAssignTrack] = useState("");
  const [assignDueDate, setAssignDueDate] = useState("");
  const [assignSelectedUserIds, setAssignSelectedUserIds] = useState<string[]>([]);
  const [assignJobFunction, setAssignJobFunction] = useState("");
  const isAdmin = user?.role === "OWNER" || user?.role === "OFFICE_ADMIN" || user?.role === "COMPLIANCE_OFFICER";

  const assignAtHireMutation = useMutation({
    mutationFn: async ({ moduleId, assignAtHire }: { moduleId: string; assignAtHire: boolean }) => {
      const res = await apiRequest("PATCH", `/api/modules/${moduleId}/assign-at-hire`, { assignAtHire });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/modules"] });
      toast({ title: "Assign at hire setting updated" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to update", description: err.message });
    },
  });

  const cloneMutation = useMutation({
    mutationFn: async (moduleId: string) => {
      const res = await apiRequest("POST", `/api/builder/modules/${moduleId}/clone`);
      return res.json();
    },
    onSuccess: (cloned) => {
      queryClient.invalidateQueries({ queryKey: ["/api/modules"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      toast({ title: "Module cloned for editing" });
      navigate(`/app/builder/${cloned.id}`);
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to clone", description: err.message });
    },
  });

  const [adminView, setAdminView] = useState<"catalog" | "my-training">("catalog");

  const { data: modules, isLoading } = useQuery<ModuleTemplate[]>({ queryKey: ["/api/modules"] });
  const { data: staff } = useQuery<User[]>({ queryKey: ["/api/staff"], enabled: isAdmin });
  const { data: myTraining } = useQuery<MyTraining[]>({ queryKey: ["/api/my-training"] });
  const { data: trackLabels } = useQuery<TrackLabel[]>({ queryKey: ["/api/builder/tracks"], enabled: isAdmin });
  const { data: jobFunctionsData } = useQuery<{ id: string; name: string; isBuiltIn: boolean }[]>({ queryKey: ["/api/job-functions"], enabled: isAdmin });
  const allJobFunctions = jobFunctionsData?.map(j => j.name) || ["Dentist", "Hygienist", "Assistant", "Front Desk", "Office Manager"];

  function resetAssignDialog() {
    setAssignTarget("office");
    setAssignContentType("module");
    setAssignStep("select");
    setAssignModuleId("");
    setAssignTrack("");
    setAssignDueDate("");
    setAssignSelectedUserIds([]);
    setAssignJobFunction("");
  }

  const unifiedAssignMutation = useMutation({
    mutationFn: async () => {
      if (!canProceedTrainingAssign()) throw new Error("Please fill in all required fields");
      const dueDate = assignDueDate || undefined;
      if (assignTarget === "office") {
        if (assignContentType === "module") {
          const res = await apiRequest("POST", "/api/assignments/entire-office", { moduleTemplateId: assignModuleId, dueDate });
          return res.json();
        } else {
          const res = await apiRequest("POST", "/api/assignments/entire-office/by-track", { track: assignTrack, dueDate });
          return res.json();
        }
      } else if (assignTarget === "role") {
        if (assignContentType === "module") {
          const res = await apiRequest("POST", "/api/assignments/by-role", { jobFunction: assignJobFunction, moduleTemplateId: assignModuleId, dueDate: assignDueDate });
          return res.json();
        } else {
          const res = await apiRequest("POST", "/api/assignments/by-track-and-role", { jobFunction: assignJobFunction, track: assignTrack, dueDate: assignDueDate });
          return res.json();
        }
      } else {
        if (assignContentType === "module") {
          const res = await apiRequest("POST", "/api/assignments", { userIds: assignSelectedUserIds, moduleTemplateId: assignModuleId, dueDate: assignDueDate });
          const created = await res.json();
          return { assigned: Array.isArray(created) ? created.length : 0, skipped: assignSelectedUserIds.length - (Array.isArray(created) ? created.length : 0) };
        } else {
          const res = await apiRequest("POST", "/api/assignments/by-track", { userIds: assignSelectedUserIds, track: assignTrack, dueDate: assignDueDate });
          return res.json();
        }
      }
    },
    onSuccess: (result: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/assignments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      setAssignOpen(false);
      resetAssignDialog();
      const desc = result?.modules
        ? `${result.assigned} assignment(s) across ${result.modules} module(s)${result.skipped > 0 ? `, ${result.skipped} skipped` : ""}`
        : `${result.assigned} assignment(s) created${result.skipped > 0 ? `, ${result.skipped} skipped` : ""}`;
      toast({ title: "Training assigned successfully", description: desc });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  function getTrainingAssignSummary() {
    const parts: string[] = [];
    if (assignTarget === "office") parts.push("Entire Office");
    else if (assignTarget === "role") parts.push(`Job Role: ${assignJobFunction}`);
    else parts.push(`${assignSelectedUserIds.length} individual user${assignSelectedUserIds.length !== 1 ? "s" : ""}`);
    if (assignContentType === "module") {
      const mod = modules?.find(m => m.id === assignModuleId);
      parts.push(`Module: ${mod ? mod.title : assignModuleId}`);
    } else {
      parts.push(`Track: ${assignTrack}`);
    }
    return parts;
  }

  function canProceedTrainingAssign() {
    if (assignContentType === "module" && !assignModuleId) return false;
    if (assignContentType === "track" && !assignTrack) return false;
    if (assignTarget === "role" && !assignJobFunction) return false;
    if (assignTarget === "users" && assignSelectedUserIds.length === 0) return false;
    return true;
  }

  const availableTracks = getTrackTabs(modules, trackLabels);

  const jobRoleCounts = staff?.filter((s) => s.isActive).reduce((acc, s) => {
    const job = s.jobFunction || "Unknown";
    acc[job] = (acc[job] || 0) + 1;
    return acc;
  }, {} as Record<string, number>) || {};

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-48" />)}
        </div>
      </div>
    );
  }

  const MyTrainingCard = ({ training }: { training: MyTraining }) => {
    const isCompleted = training.status === "COMPLETED";
    return (
      <Card className={isCompleted ? "" : "hover-elevate"} data-testid={`card-my-module-${training.moduleId}`}>
        <CardContent className="p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <Badge variant={training.moduleTrack === "HIPAA" ? "default" : training.moduleTrack === "OSHA" ? "secondary" : "outline"}>
              {training.moduleTrack}
            </Badge>
            <div className="flex items-center gap-2">
              {isCompleted ? (
                <Badge variant="outline" className="text-xs border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400" data-testid={`badge-completed-${training.moduleId}`}>
                  <CheckCircle className="mr-1 h-3 w-3" />
                  Completed
                </Badge>
              ) : (
                <Badge variant="outline" className="text-xs" data-testid={`badge-incomplete-${training.moduleId}`}>
                  <Clock className="mr-1 h-3 w-3" />
                  Incomplete
                </Badge>
              )}
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                {training.estMinutes} min
              </span>
            </div>
          </div>
          <h3 className="mb-2 font-semibold">{training.moduleTitle}</h3>
          <p className="mb-4 text-sm text-muted-foreground line-clamp-2">
            Version {training.version}
            {training.dueDate && !isCompleted && (
              <> &middot; Due {new Date(training.dueDate).toLocaleDateString()}</>
            )}
          </p>
          <Link href={`/app/training/${training.moduleId}`}>
            <Button
              variant={isCompleted ? "outline" : "default"}
              size="sm"
              className="w-full"
              data-testid={`button-view-module-${training.moduleId}`}
            >
              {isCompleted ? "Review" : "Start Training"}
              <ArrowRight className="ml-2 h-3 w-3" />
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  };

  const myTrainingTracks = myTraining
    ? Array.from(new Set(myTraining.map((t) => t.moduleTrack || "CUSTOM"))).sort((a, b) => {
        const ai = BUILT_IN_TRACK_ORDER.indexOf(a);
        const bi = BUILT_IN_TRACK_ORDER.indexOf(b);
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.localeCompare(b);
      })
    : [];
  const myTrainingCompletedCount = myTraining?.filter((t) => t.status === "COMPLETED").length ?? 0;

  const MyTrainingSection = () => (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {myTrainingCompletedCount} of {myTraining?.length ?? 0} training{(myTraining?.length ?? 0) !== 1 ? "s" : ""} completed
      </p>

      {!myTraining || myTraining.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-12 text-center">
            <BookOpen className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
            <p className="text-sm text-muted-foreground">No training assigned yet. Check back later for new assignments.</p>
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue={myTrainingTracks[0] || "HIPAA"}>
          <TabsList className="flex-wrap">
            {myTrainingTracks.map((track) => {
              const count = myTraining.filter((t) => (t.moduleTrack || "CUSTOM") === track).length;
              return (
                <TabsTrigger key={track} value={track} data-testid={`tab-my-${track.toLowerCase().replace(/\s+/g, "-")}`}>
                  {track} ({count})
                </TabsTrigger>
              );
            })}
          </TabsList>
          {myTrainingTracks.map((track) => {
            const trackTraining = myTraining.filter((t) => (t.moduleTrack || "CUSTOM") === track);
            return (
              <TabsContent key={track} value={track} className="mt-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {trackTraining.map((t) => <MyTrainingCard key={t.id} training={t} />)}
                </div>
                {trackTraining.length === 0 && (
                  <div className="flex flex-col items-center py-12 text-center">
                    <BookOpen className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
                    <p className="text-sm text-muted-foreground">No {track} training assigned</p>
                  </div>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}
    </div>
  );

  if (!isAdmin) {
    return (
      <div className="space-y-6 p-6">
        <h1 className="text-2xl font-bold" data-testid="text-training-title">My Training</h1>
        <MyTrainingSection />
      </div>
    );
  }

  const adminTracks = getTrackTabs(modules, trackLabels);

  const handleEditModule = (mod: ModuleTemplate) => {
    if (mod.source === "CUSTOM" && mod.orgId) {
      navigate(`/app/builder/${mod.id}`);
    } else {
      cloneMutation.mutate(mod.id);
    }
  };

  const ModuleCard = ({ mod }: { mod: ModuleTemplate }) => (
    <Card className="hover-elevate" data-testid={`card-module-${mod.id}`}>
      <CardContent className="p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Badge variant={mod.moduleTrack === "HIPAA" ? "default" : mod.moduleTrack === "OSHA" ? "secondary" : "outline"}>
            {mod.moduleTrack || mod.track}
          </Badge>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {mod.estMinutes} min
          </span>
        </div>
        <h3 className="mb-2 font-semibold">{mod.title}</h3>
        <p className="mb-4 text-sm text-muted-foreground line-clamp-2">
          Version {mod.version}
        </p>
        {isAdmin && (
          <div className="mb-3 flex items-center justify-between gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground" data-testid={`label-assign-at-hire-${mod.id}`}>
                  <UserPlus className="h-3 w-3" />
                  Assign at hire
                </label>
              </TooltipTrigger>
              <TooltipContent>
                <p>Automatically assign this training to new staff when they are added</p>
              </TooltipContent>
            </Tooltip>
            <Switch
              checked={!!mod.assignAtHire}
              onCheckedChange={(checked) => assignAtHireMutation.mutate({ moduleId: mod.id, assignAtHire: checked })}
              data-testid={`switch-assign-at-hire-${mod.id}`}
            />
          </div>
        )}
        <div className="flex gap-2">
          <Link href={`/app/training/${mod.id}`} className="flex-1">
            <Button variant="outline" size="sm" className="w-full" data-testid={`button-view-module-${mod.id}`}>
              View Module
              <ArrowRight className="ml-2 h-3 w-3" />
            </Button>
          </Link>
          {isAdmin && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleEditModule(mod)}
              disabled={cloneMutation.isPending}
              data-testid={`button-edit-module-${mod.id}`}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-training-title">Training</h1>
        </div>
      </div>

      <Tabs value={adminView} onValueChange={(v) => setAdminView(v as "catalog" | "my-training")}>
        <TabsList>
          <TabsTrigger value="catalog" data-testid="tab-catalog">
            <BookOpen className="mr-2 h-4 w-4" />
            Training Catalog
          </TabsTrigger>
          <TabsTrigger value="my-training" data-testid="tab-my-training">
            <CheckCircle className="mr-2 h-4 w-4" />
            My Training
            {myTraining && myTraining.length > 0 && (
              <Badge variant="secondary" className="ml-2 text-xs">
                {myTrainingCompletedCount}/{myTraining.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="my-training" className="mt-4">
          <MyTrainingSection />
        </TabsContent>

        <TabsContent value="catalog" className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-muted-foreground">{modules?.length || 0} modules available</p>
        <div className="flex flex-wrap items-center gap-2">
            <Dialog open={assignOpen} onOpenChange={(open) => { setAssignOpen(open); if (!open) resetAssignDialog(); }}>
              <DialogTrigger asChild>
                <Button data-testid="button-assign-training">
                  <Send className="mr-2 h-4 w-4" />
                  Assign Training
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>{assignStep === "confirm" ? "Confirm Assignment" : "Assign Training"}</DialogTitle>
                  <DialogDescription>
                    {assignStep === "confirm"
                      ? "Review your selection before assigning."
                      : "Select who to assign training to and what content to assign."}
                  </DialogDescription>
                </DialogHeader>

                {assignStep === "select" ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-sm font-medium mb-2">Assign To</p>
                      <div className="flex gap-2 flex-wrap">
                        <Button
                          variant={assignTarget === "office" ? "default" : "outline"}
                          size="sm"
                          onClick={() => { setAssignTarget("office"); setAssignSelectedUserIds([]); setAssignJobFunction(""); }}
                          data-testid="button-target-entire-office"
                        >
                          <Users className="h-4 w-4 mr-1" />
                          Entire Office
                        </Button>
                        <Button
                          variant={assignTarget === "role" ? "default" : "outline"}
                          size="sm"
                          onClick={() => { setAssignTarget("role"); setAssignSelectedUserIds([]); }}
                          data-testid="button-target-by-role"
                        >
                          By Job Role
                        </Button>
                        <Button
                          variant={assignTarget === "users" ? "default" : "outline"}
                          size="sm"
                          onClick={() => { setAssignTarget("users"); setAssignJobFunction(""); }}
                          data-testid="button-target-individual"
                        >
                          Individual
                        </Button>
                      </div>
                    </div>

                    {assignTarget === "office" && (
                      <div className="rounded-md border p-3">
                        <p className="text-sm text-muted-foreground" data-testid="text-entire-office-info">
                          All active staff members ({staff?.filter(s => s.isActive).length || 0}) will be assigned.
                        </p>
                      </div>
                    )}

                    {assignTarget === "role" && (
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Job Role</label>
                        <Select value={assignJobFunction} onValueChange={setAssignJobFunction}>
                          <SelectTrigger data-testid="select-assign-job-role">
                            <SelectValue placeholder="Select job role" />
                          </SelectTrigger>
                          <SelectContent>
                            {allJobFunctions.map((job) => (
                              <SelectItem key={job} value={job}>
                                {job} ({jobRoleCounts[job] || 0} active)
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {assignTarget === "users" && (
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Staff Members</label>
                        <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
                          {staff?.filter((s) => s.isActive).map((s) => (
                            <label
                              key={s.id}
                              className="flex items-center gap-2 rounded-md px-2 py-1 cursor-pointer hover-elevate"
                              data-testid={`staff-option-${s.id}`}
                            >
                              <Checkbox
                                checked={assignSelectedUserIds.includes(s.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setAssignSelectedUserIds([...assignSelectedUserIds, s.id]);
                                  } else {
                                    setAssignSelectedUserIds(assignSelectedUserIds.filter((uid) => uid !== s.id));
                                  }
                                }}
                              />
                              <span className="text-sm">{s.name}</span>
                              <span className="text-xs text-muted-foreground ml-auto">{s.jobFunction}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="text-sm font-medium mb-2">Content Type</p>
                      <div className="flex gap-2">
                        <Button
                          variant={assignContentType === "module" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setAssignContentType("module")}
                          data-testid="button-content-module"
                        >
                          Single Module
                        </Button>
                        <Button
                          variant={assignContentType === "track" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setAssignContentType("track")}
                          data-testid="button-content-track"
                        >
                          Entire Track
                        </Button>
                      </div>
                    </div>

                    {assignContentType === "module" ? (
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Training Module</label>
                        <Select value={assignModuleId} onValueChange={setAssignModuleId}>
                          <SelectTrigger data-testid="select-assign-module">
                            <SelectValue placeholder="Select module" />
                          </SelectTrigger>
                          <SelectContent>
                            {modules?.map((m) => (
                              <SelectItem key={m.id} value={m.id}>{m.moduleTrack || m.track}: {m.title}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Training Track</label>
                        <Select value={assignTrack} onValueChange={setAssignTrack}>
                          <SelectTrigger data-testid="select-assign-track">
                            <SelectValue placeholder="Select track" />
                          </SelectTrigger>
                          <SelectContent>
                            {availableTracks.map((t) => (
                              <SelectItem key={t} value={t}>{t} ({getModulesForTrack(modules, t).length} modules)</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="text-sm font-medium">Due Date (optional)</label>
                      <Input
                        type="date"
                        value={assignDueDate}
                        onChange={(e) => setAssignDueDate(e.target.value)}
                        data-testid="input-assign-due-date"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="rounded-md border p-3 space-y-2">
                      {getTrainingAssignSummary().map((line, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-sm font-medium">{line.split(": ")[0]}</span>
                          <span className="text-sm" data-testid={`text-confirm-line-${i}`}>{line.includes(": ") ? line.split(": ").slice(1).join(": ") : line}</span>
                        </div>
                      ))}
                      {assignDueDate && (
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-sm font-medium">Due Date</span>
                          <span className="text-sm" data-testid="text-confirm-due-date">{new Date(assignDueDate).toLocaleDateString()}</span>
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Staff who already have this assignment will be skipped.
                    </p>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  {assignStep === "confirm" ? (
                    <>
                      <Button variant="outline" onClick={() => setAssignStep("select")} data-testid="button-back-assign">
                        Back
                      </Button>
                      <Button
                        onClick={() => unifiedAssignMutation.mutate()}
                        disabled={unifiedAssignMutation.isPending}
                        data-testid="button-submit-assign"
                      >
                        {unifiedAssignMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        <Send className="h-4 w-4 mr-2" />
                        Confirm & Assign
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="outline" onClick={() => setAssignOpen(false)} data-testid="button-cancel-assign">
                        Cancel
                      </Button>
                      <Button
                        onClick={() => setAssignStep("confirm")}
                        disabled={!canProceedTrainingAssign()}
                        data-testid="button-next-assign"
                      >
                        Review
                      </Button>
                    </>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </div>
      </div>

      <Tabs defaultValue={adminTracks[0] || "HIPAA"}>
        <TabsList className="flex-wrap">
          {adminTracks.map((track) => {
            const trackModules = getModulesForTrack(modules, track);
            return (
              <TabsTrigger key={track} value={track} data-testid={`tab-${track.toLowerCase().replace(/\s+/g, "-")}`}>
                {track} ({trackModules.length})
              </TabsTrigger>
            );
          })}
        </TabsList>
        {adminTracks.map((track) => {
          const trackModules = getModulesForTrack(modules, track);
          return (
            <TabsContent key={track} value={track} className="mt-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {trackModules.map((mod) => <ModuleCard key={mod.id} mod={mod} />)}
              </div>
              {trackModules.length === 0 && (
                <div className="flex flex-col items-center py-12 text-center">
                  <BookOpen className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
                  <p className="text-sm text-muted-foreground">No {track} modules available</p>
                </div>
              )}
            </TabsContent>
          );
        })}
      </Tabs>
        </TabsContent>
      </Tabs>
    </div>
  );
}
