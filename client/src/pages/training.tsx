import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { assignTrainingSchema, assignTrackSchema, assignByRoleSchema, assignTrackByRoleSchema } from "@shared/schema";
import { z } from "zod";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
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

type AssignForm = z.infer<typeof assignTrainingSchema>;
type AssignTrackForm = z.infer<typeof assignTrackSchema>;
type AssignByRoleForm = z.infer<typeof assignByRoleSchema>;
type AssignTrackByRoleForm = z.infer<typeof assignTrackByRoleSchema>;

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
  const [assignByRoleOpen, setAssignByRoleOpen] = useState(false);
  const [assignEntireOfficeOpen, setAssignEntireOfficeOpen] = useState(false);
  const [assignMode, setAssignMode] = useState<"module" | "track">("module");
  const [assignByRoleMode, setAssignByRoleMode] = useState<"module" | "track">("module");
  const [assignEntireOfficeMode, setAssignEntireOfficeMode] = useState<"module" | "track">("module");
  const [entireOfficeModuleId, setEntireOfficeModuleId] = useState("");
  const [entireOfficeTrack, setEntireOfficeTrack] = useState("");
  const [entireOfficeDueDate, setEntireOfficeDueDate] = useState("");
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

  const form = useForm<AssignForm>({
    resolver: zodResolver(assignTrainingSchema),
    defaultValues: { userIds: [], moduleTemplateId: "", dueDate: "" },
  });

  const trackForm = useForm<AssignTrackForm>({
    resolver: zodResolver(assignTrackSchema),
    defaultValues: { userIds: [], track: "", dueDate: "" },
  });

  const roleForm = useForm<AssignByRoleForm>({
    resolver: zodResolver(assignByRoleSchema),
    defaultValues: { jobFunction: "Dentist", moduleTemplateId: "", dueDate: "" },
  });

  const roleTrackForm = useForm<AssignTrackByRoleForm>({
    resolver: zodResolver(assignTrackByRoleSchema),
    defaultValues: { jobFunction: "Dentist", track: "", dueDate: "" },
  });

  const assignMutation = useMutation({
    mutationFn: async (data: AssignForm) => {
      await apiRequest("POST", "/api/assignments", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/assignments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      setAssignOpen(false);
      form.reset();
      toast({ title: "Training assigned successfully" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const assignTrackMutation = useMutation({
    mutationFn: async (data: AssignTrackForm) => {
      const res = await apiRequest("POST", "/api/assignments/by-track", data);
      return res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/assignments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      setAssignOpen(false);
      trackForm.reset();
      toast({
        title: "Track assigned successfully",
        description: `${result.assigned} assignment(s) created across ${result.modules} module(s)${result.skipped > 0 ? `, ${result.skipped} already completed` : ""}`,
      });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const assignByRoleMutation = useMutation({
    mutationFn: async (data: AssignByRoleForm) => {
      const res = await apiRequest("POST", "/api/assignments/by-role", data);
      return res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/assignments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      setAssignByRoleOpen(false);
      roleForm.reset({ jobFunction: "Dentist", moduleTemplateId: "", dueDate: "" });
      toast({
        title: "Training assigned by role",
        description: `Assigned to ${result.assigned} staff member(s)${result.skipped > 0 ? `, ${result.skipped} already completed` : ""}`,
      });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const assignTrackByRoleMutation = useMutation({
    mutationFn: async (data: AssignTrackByRoleForm) => {
      const res = await apiRequest("POST", "/api/assignments/by-track-and-role", data);
      return res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/assignments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      setAssignByRoleOpen(false);
      roleTrackForm.reset({ jobFunction: "Dentist", track: "", dueDate: "" });
      toast({
        title: "Track assigned by role",
        description: `${result.assigned} assignment(s) created across ${result.modules} module(s)${result.skipped > 0 ? `, ${result.skipped} already completed` : ""}`,
      });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const assignEntireOfficeMutation = useMutation({
    mutationFn: async (data: { moduleTemplateId: string; dueDate?: string }) => {
      const res = await apiRequest("POST", "/api/assignments/entire-office", data);
      return res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/assignments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      setAssignEntireOfficeOpen(false);
      setEntireOfficeModuleId("");
      setEntireOfficeDueDate("");
      toast({
        title: "Assigned to entire office",
        description: `${result.assigned} assignment(s) created${result.skipped > 0 ? `, ${result.skipped} skipped` : ""}`,
      });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const assignEntireOfficeByTrackMutation = useMutation({
    mutationFn: async (data: { track: string; dueDate?: string }) => {
      const res = await apiRequest("POST", "/api/assignments/entire-office/by-track", data);
      return res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/assignments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      setAssignEntireOfficeOpen(false);
      setEntireOfficeTrack("");
      setEntireOfficeDueDate("");
      toast({
        title: "Track assigned to entire office",
        description: `${result.assigned} assignment(s) created across ${result.modules} module(s)${result.skipped > 0 ? `, ${result.skipped} skipped` : ""}`,
      });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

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
            <Dialog open={assignByRoleOpen} onOpenChange={(open) => { setAssignByRoleOpen(open); if (!open) setAssignByRoleMode("module"); }}>
              <DialogTrigger asChild>
                <Button variant="outline" data-testid="button-assign-by-role">
                  <Users className="mr-2 h-4 w-4" />
                  Assign By Role
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Assign Training By Job Role</DialogTitle>
                  <DialogDescription>Assign training to all active staff with a specific job function.</DialogDescription>
                </DialogHeader>
                <Tabs value={assignByRoleMode} onValueChange={(v) => setAssignByRoleMode(v as "module" | "track")} className="w-full">
                  <TabsList className="w-full">
                    <TabsTrigger value="module" className="flex-1" data-testid="tab-role-module">Single Module</TabsTrigger>
                    <TabsTrigger value="track" className="flex-1" data-testid="tab-role-track">Entire Track</TabsTrigger>
                  </TabsList>
                  <TabsContent value="module">
                    <Form {...roleForm}>
                      <form onSubmit={roleForm.handleSubmit((v) => assignByRoleMutation.mutate(v))} className="space-y-4">
                        <FormField control={roleForm.control} name="jobFunction" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Job Role</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl><SelectTrigger data-testid="select-role-job"><SelectValue placeholder="Select role" /></SelectTrigger></FormControl>
                              <SelectContent>
                                {allJobFunctions.map((job) => (
                                  <SelectItem key={job} value={job}>
                                    {job} ({jobRoleCounts[job] || 0} active)
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={roleForm.control} name="moduleTemplateId" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Training Module</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl><SelectTrigger data-testid="select-role-module"><SelectValue placeholder="Select module" /></SelectTrigger></FormControl>
                              <SelectContent>
                                {modules?.map((m) => (
                                  <SelectItem key={m.id} value={m.id}>{m.moduleTrack || m.track}: {m.title}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={roleForm.control} name="dueDate" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Due Date (optional)</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} data-testid="input-role-due-date" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <Button type="submit" className="w-full" disabled={assignByRoleMutation.isPending} data-testid="button-submit-role-assign">
                          {assignByRoleMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Assign Module to Role
                        </Button>
                      </form>
                    </Form>
                  </TabsContent>
                  <TabsContent value="track">
                    <Form {...roleTrackForm}>
                      <form onSubmit={roleTrackForm.handleSubmit((v) => assignTrackByRoleMutation.mutate(v))} className="space-y-4">
                        <FormField control={roleTrackForm.control} name="jobFunction" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Job Role</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl><SelectTrigger data-testid="select-role-track-job"><SelectValue placeholder="Select role" /></SelectTrigger></FormControl>
                              <SelectContent>
                                {allJobFunctions.map((job) => (
                                  <SelectItem key={job} value={job}>
                                    {job} ({jobRoleCounts[job] || 0} active)
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={roleTrackForm.control} name="track" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Training Track</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl><SelectTrigger data-testid="select-role-track"><SelectValue placeholder="Select track" /></SelectTrigger></FormControl>
                              <SelectContent>
                                {availableTracks.map((t) => (
                                  <SelectItem key={t} value={t}>{t} ({getModulesForTrack(modules, t).length} modules)</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={roleTrackForm.control} name="dueDate" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Due Date (optional)</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} data-testid="input-role-track-due-date" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <Button type="submit" className="w-full" disabled={assignTrackByRoleMutation.isPending} data-testid="button-submit-role-track-assign">
                          {assignTrackByRoleMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Assign All in Track to Role
                        </Button>
                      </form>
                    </Form>
                  </TabsContent>
                </Tabs>
              </DialogContent>
            </Dialog>

            <Dialog open={assignEntireOfficeOpen} onOpenChange={(open) => { setAssignEntireOfficeOpen(open); if (!open) { setAssignEntireOfficeMode("module"); setEntireOfficeModuleId(""); setEntireOfficeTrack(""); setEntireOfficeDueDate(""); } }}>
              <DialogTrigger asChild>
                <Button variant="outline" data-testid="button-assign-entire-office">
                  <Users className="mr-2 h-4 w-4" />
                  Assign to Entire Office
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Assign to Entire Office</DialogTitle>
                  <DialogDescription>Assign training to all active staff members in the office.</DialogDescription>
                </DialogHeader>
                <Tabs value={assignEntireOfficeMode} onValueChange={(v) => setAssignEntireOfficeMode(v as "module" | "track")} className="w-full">
                  <TabsList className="w-full">
                    <TabsTrigger value="module" className="flex-1" data-testid="tab-entire-office-module">Single Module</TabsTrigger>
                    <TabsTrigger value="track" className="flex-1" data-testid="tab-entire-office-track">Entire Track</TabsTrigger>
                  </TabsList>
                  <TabsContent value="module" className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Training Module</label>
                      <Select value={entireOfficeModuleId} onValueChange={setEntireOfficeModuleId}>
                        <SelectTrigger data-testid="select-entire-office-module"><SelectValue placeholder="Select module" /></SelectTrigger>
                        <SelectContent>
                          {modules?.map((m) => (
                            <SelectItem key={m.id} value={m.id}>{m.moduleTrack || m.track}: {m.title}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Due Date (optional)</label>
                      <Input type="date" value={entireOfficeDueDate} onChange={(e) => setEntireOfficeDueDate(e.target.value)} data-testid="input-entire-office-due-date" />
                    </div>
                    <Button
                      className="w-full"
                      disabled={!entireOfficeModuleId || assignEntireOfficeMutation.isPending}
                      onClick={() => assignEntireOfficeMutation.mutate({ moduleTemplateId: entireOfficeModuleId, dueDate: entireOfficeDueDate || undefined })}
                      data-testid="button-submit-entire-office"
                    >
                      {assignEntireOfficeMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Assign to All Staff
                    </Button>
                  </TabsContent>
                  <TabsContent value="track" className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Training Track</label>
                      <Select value={entireOfficeTrack} onValueChange={setEntireOfficeTrack}>
                        <SelectTrigger data-testid="select-entire-office-track"><SelectValue placeholder="Select track" /></SelectTrigger>
                        <SelectContent>
                          {availableTracks.map((t) => (
                            <SelectItem key={t} value={t}>{t} ({getModulesForTrack(modules, t).length} modules)</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Due Date (optional)</label>
                      <Input type="date" value={entireOfficeDueDate} onChange={(e) => setEntireOfficeDueDate(e.target.value)} data-testid="input-entire-office-track-due-date" />
                    </div>
                    <Button
                      className="w-full"
                      disabled={!entireOfficeTrack || assignEntireOfficeByTrackMutation.isPending}
                      onClick={() => assignEntireOfficeByTrackMutation.mutate({ track: entireOfficeTrack, dueDate: entireOfficeDueDate || undefined })}
                      data-testid="button-submit-entire-office-track"
                    >
                      {assignEntireOfficeByTrackMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Assign Track to All Staff
                    </Button>
                  </TabsContent>
                </Tabs>
              </DialogContent>
            </Dialog>

            <Dialog open={assignOpen} onOpenChange={(open) => { setAssignOpen(open); if (!open) setAssignMode("module"); }}>
              <DialogTrigger asChild>
                <Button data-testid="button-assign-training">
                  <Send className="mr-2 h-4 w-4" />
                  Assign Training
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Assign Training</DialogTitle>
                  <DialogDescription>Select staff members to assign training to.</DialogDescription>
                </DialogHeader>
                <Tabs value={assignMode} onValueChange={(v) => setAssignMode(v as "module" | "track")} className="w-full">
                  <TabsList className="w-full">
                    <TabsTrigger value="module" className="flex-1" data-testid="tab-assign-module">Single Module</TabsTrigger>
                    <TabsTrigger value="track" className="flex-1" data-testid="tab-assign-track">Entire Track</TabsTrigger>
                  </TabsList>
                  <TabsContent value="module">
                    <Form {...form}>
                      <form onSubmit={form.handleSubmit((v) => assignMutation.mutate(v))} className="space-y-4">
                        <FormField control={form.control} name="moduleTemplateId" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Training Module</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl><SelectTrigger data-testid="select-assign-module"><SelectValue placeholder="Select module" /></SelectTrigger></FormControl>
                              <SelectContent>
                                {modules?.map((m) => (
                                  <SelectItem key={m.id} value={m.id}>{m.moduleTrack || m.track}: {m.title}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={form.control} name="userIds" render={() => (
                          <FormItem>
                            <FormLabel>Staff Members</FormLabel>
                            <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
                              {staff?.filter((s) => s.isActive).map((s) => (
                                <FormField
                                  key={s.id}
                                  control={form.control}
                                  name="userIds"
                                  render={({ field }) => (
                                    <div className="flex items-center gap-2">
                                      <Checkbox
                                        checked={field.value?.includes(s.id)}
                                        onCheckedChange={(checked) => {
                                          const current = field.value || [];
                                          field.onChange(
                                            checked
                                              ? [...current, s.id]
                                              : current.filter((id: string) => id !== s.id)
                                          );
                                        }}
                                        data-testid={`checkbox-staff-${s.id}`}
                                      />
                                      <span className="text-sm">{s.name} ({s.jobFunction})</span>
                                    </div>
                                  )}
                                />
                              ))}
                            </div>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={form.control} name="dueDate" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Due Date (optional)</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} data-testid="input-due-date" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <Button type="submit" className="w-full" disabled={assignMutation.isPending} data-testid="button-submit-assign">
                          {assignMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Assign Module
                        </Button>
                      </form>
                    </Form>
                  </TabsContent>
                  <TabsContent value="track">
                    <Form {...trackForm}>
                      <form onSubmit={trackForm.handleSubmit((v) => assignTrackMutation.mutate(v))} className="space-y-4">
                        <FormField control={trackForm.control} name="track" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Training Track</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl><SelectTrigger data-testid="select-assign-track"><SelectValue placeholder="Select track" /></SelectTrigger></FormControl>
                              <SelectContent>
                                {availableTracks.map((t) => (
                                  <SelectItem key={t} value={t}>{t} ({getModulesForTrack(modules, t).length} modules)</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={trackForm.control} name="userIds" render={() => (
                          <FormItem>
                            <FormLabel>Staff Members</FormLabel>
                            <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
                              {staff?.filter((s) => s.isActive).map((s) => (
                                <FormField
                                  key={s.id}
                                  control={trackForm.control}
                                  name="userIds"
                                  render={({ field }) => (
                                    <div className="flex items-center gap-2">
                                      <Checkbox
                                        checked={field.value?.includes(s.id)}
                                        onCheckedChange={(checked) => {
                                          const current = field.value || [];
                                          field.onChange(
                                            checked
                                              ? [...current, s.id]
                                              : current.filter((id: string) => id !== s.id)
                                          );
                                        }}
                                        data-testid={`checkbox-track-staff-${s.id}`}
                                      />
                                      <span className="text-sm">{s.name} ({s.jobFunction})</span>
                                    </div>
                                  )}
                                />
                              ))}
                            </div>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={trackForm.control} name="dueDate" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Due Date (optional)</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} data-testid="input-track-due-date" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <Button type="submit" className="w-full" disabled={assignTrackMutation.isPending} data-testid="button-submit-track-assign">
                          {assignTrackMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Assign All in Track
                        </Button>
                      </form>
                    </Form>
                  </TabsContent>
                </Tabs>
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
