import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createCustomModuleSchema, createTrackLabelSchema } from "@shared/schema";
import { z } from "zod";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Clock, Loader2, Wrench, FileText, Tag, X, Trash2, Archive, Pencil, Check, Lock } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient as qc } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import type { ModuleTemplate } from "@shared/schema";

type CreateForm = z.infer<typeof createCustomModuleSchema>;

interface TrackLabel {
  id: string;
  name: string;
  orgId: string;
  createdAt: string;
}

const BUILT_IN_TRACKS = ["HIPAA", "OSHA", "CUSTOM"];

export default function BuilderPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [trackMgmtOpen, setTrackMgmtOpen] = useState(false);
  const [newTrackName, setNewTrackName] = useState("");
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editingTrackName, setEditingTrackName] = useState("");

  const isPlatformAdmin = user?.platformRole === "PLATFORM_ADMIN";

  const { data: modules, isLoading } = useQuery<ModuleTemplate[]>({ queryKey: ["/api/builder/modules"] });
  const { data: customTracks } = useQuery<TrackLabel[]>({ queryKey: ["/api/builder/tracks"] });

  const allTrackOptions = ["CUSTOM", ...(customTracks?.map(t => t.name) || [])];

  const form = useForm<CreateForm>({
    resolver: zodResolver(createCustomModuleSchema),
    defaultValues: { title: "", moduleTrack: "CUSTOM", estMinutes: 30, contentMarkdown: "", videoUrl: "" },
  });

  const createMutation = useMutation({
    mutationFn: async (data: CreateForm) => {
      const res = await apiRequest("POST", "/api/builder/modules", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      setCreateOpen(false);
      form.reset();
      toast({ title: "Module created as draft" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const createTrackMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await apiRequest("POST", "/api/builder/tracks", { name });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/tracks"] });
      setNewTrackName("");
      toast({ title: "Track created" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const deleteTrackMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/builder/tracks/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/tracks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      toast({ title: "Track and its modules deleted" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const renameTrackMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const res = await apiRequest("PATCH", `/api/builder/tracks/${id}`, { name });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/tracks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      setEditingTrackId(null);
      setEditingTrackName("");
      toast({ title: "Track renamed" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const deleteModuleMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/builder/modules/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      toast({ title: "Module deleted" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const archiveModuleMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/builder/modules/${id}/unpublish`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      toast({ title: "Module archived" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const statusBadge = (status: string) => {
    switch (status) {
      case "PUBLISHED": return <Badge variant="default">Published</Badge>;
      case "ARCHIVED": return <Badge variant="secondary">Archived</Badge>;
      default: return <Badge variant="outline">Draft</Badge>;
    }
  };

  const trackBadge = (track: string) => {
    switch (track) {
      case "HIPAA": return <Badge variant="default">HIPAA</Badge>;
      case "OSHA": return <Badge variant="secondary">OSHA</Badge>;
      case "CUSTOM": return <Badge variant="outline">Custom</Badge>;
      default: return <Badge variant="outline">{track}</Badge>;
    }
  };

  const isLibraryModule = (mod: ModuleTemplate) => mod.source === "LIBRARY";
  const canEditModule = (mod: ModuleTemplate) => !isLibraryModule(mod) || isPlatformAdmin;

  const sortedModules = [...(modules || [])].sort((a, b) => {
    const trackCompare = a.moduleTrack.localeCompare(b.moduleTrack);
    if (trackCompare !== 0) return trackCompare;
    return a.title.localeCompare(b.title);
  });

  const groupedByTrack: Record<string, ModuleTemplate[]> = {};
  for (const mod of sortedModules) {
    const track = mod.moduleTrack || "CUSTOM";
    if (!groupedByTrack[track]) groupedByTrack[track] = [];
    groupedByTrack[track].push(mod);
  }

  const trackOrder = Object.keys(groupedByTrack).sort((a, b) => {
    const aIdx = BUILT_IN_TRACKS.indexOf(a);
    const bIdx = BUILT_IN_TRACKS.indexOf(b);
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return a.localeCompare(b);
  });

  const getModuleCountForTrack = (trackName: string) => {
    return (modules || []).filter(m => m.moduleTrack === trackName).length;
  };

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-48" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-builder-title">Module Builder</h1>
          <p className="text-muted-foreground">Create and manage custom training modules for your practice</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Dialog open={trackMgmtOpen} onOpenChange={(open) => { setTrackMgmtOpen(open); if (!open) { setEditingTrackId(null); setEditingTrackName(""); } }}>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="button-manage-tracks">
                <Tag className="mr-2 h-4 w-4" />
                Manage Tracks
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Track Labels</DialogTitle>
                <DialogDescription>Create custom track labels to organize your training modules.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-sm font-medium">Built-in Tracks</p>
                  <div className="flex flex-wrap gap-2">
                    {BUILT_IN_TRACKS.map(t => (
                      <Badge key={t} variant={t === "HIPAA" ? "default" : t === "OSHA" ? "secondary" : "outline"}>
                        {t}
                      </Badge>
                    ))}
                  </div>
                </div>
                {customTracks && customTracks.length > 0 && (
                  <div>
                    <p className="mb-2 text-sm font-medium">Custom Tracks</p>
                    <div className="space-y-2">
                      {customTracks.map(t => {
                        const moduleCount = getModuleCountForTrack(t.name);
                        return (
                          <div key={t.id} className="flex items-center justify-between gap-2 rounded-md border p-2" data-testid={`track-label-${t.id}`}>
                            {editingTrackId === t.id ? (
                              <div className="flex flex-1 items-center gap-2">
                                <Input
                                  value={editingTrackName}
                                  onChange={(e) => setEditingTrackName(e.target.value)}
                                  className="flex-1"
                                  autoFocus
                                  data-testid={`input-rename-track-${t.id}`}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" && editingTrackName.trim()) {
                                      e.preventDefault();
                                      renameTrackMutation.mutate({ id: t.id, name: editingTrackName.trim() });
                                    }
                                    if (e.key === "Escape") {
                                      setEditingTrackId(null);
                                      setEditingTrackName("");
                                    }
                                  }}
                                />
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => editingTrackName.trim() && renameTrackMutation.mutate({ id: t.id, name: editingTrackName.trim() })}
                                  disabled={!editingTrackName.trim() || renameTrackMutation.isPending}
                                  data-testid={`button-confirm-rename-${t.id}`}
                                >
                                  {renameTrackMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => { setEditingTrackId(null); setEditingTrackName(""); }}
                                  data-testid={`button-cancel-rename-${t.id}`}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            ) : (
                              <>
                                <span className="text-sm">{t.name}</span>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => { setEditingTrackId(t.id); setEditingTrackName(t.name); }}
                                    data-testid={`button-rename-track-${t.id}`}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        disabled={deleteTrackMutation.isPending}
                                        data-testid={`button-delete-track-${t.id}`}
                                      >
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Delete Track "{t.name}"</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          {moduleCount > 0
                                            ? `This will permanently delete the "${t.name}" track and all ${moduleCount} module${moduleCount !== 1 ? "s" : ""} under it. This cannot be undone.`
                                            : `This will permanently delete the "${t.name}" track. This cannot be undone.`}
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel data-testid="button-cancel-delete-track">Cancel</AlertDialogCancel>
                                        <AlertDialogAction
                                          onClick={() => deleteTrackMutation.mutate(t.id)}
                                          data-testid="button-confirm-delete-track"
                                        >
                                          Delete
                                        </AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div className="flex gap-2">
                  <Input
                    value={newTrackName}
                    onChange={(e) => setNewTrackName(e.target.value)}
                    placeholder="New track name..."
                    data-testid="input-new-track"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newTrackName.trim()) {
                        e.preventDefault();
                        createTrackMutation.mutate(newTrackName.trim());
                      }
                    }}
                  />
                  <Button
                    onClick={() => newTrackName.trim() && createTrackMutation.mutate(newTrackName.trim())}
                    disabled={!newTrackName.trim() || createTrackMutation.isPending}
                    data-testid="button-add-track"
                  >
                    {createTrackMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-create-module">
                <Plus className="mr-2 h-4 w-4" />
                Create Module
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Create Custom Module</DialogTitle>
                <DialogDescription>Start building a new training module for your practice.</DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
                  <FormField control={form.control} name="title" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Module Title</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Office Emergency Procedures" {...field} data-testid="input-module-title" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="moduleTrack" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Track</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger data-testid="select-module-track"><SelectValue placeholder="Select track" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {allTrackOptions.map(t => (
                            <SelectItem key={t} value={t}>{t === "CUSTOM" ? "Custom" : t}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="estMinutes" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Estimated Duration (minutes)</FormLabel>
                      <FormControl>
                        <Input type="number" min={1} max={480} {...field} onChange={(e) => field.onChange(parseInt(e.target.value) || 1)} data-testid="input-est-minutes" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <Button type="submit" className="w-full" disabled={createMutation.isPending} data-testid="button-submit-create">
                    {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create Draft Module
                  </Button>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {sortedModules.length > 0 ? (
        <div className="space-y-8">
          {trackOrder.map(track => (
            <div key={track} data-testid={`track-group-${track}`}>
              <div className="mb-3 flex items-center gap-2">
                {trackBadge(track)}
                <span className="text-sm text-muted-foreground">({groupedByTrack[track].length} module{groupedByTrack[track].length !== 1 ? "s" : ""})</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {groupedByTrack[track].map((mod) => {
                  const isLocked = isLibraryModule(mod) && !isPlatformAdmin;
                  return (
                    <Card key={mod.id} className="hover-elevate" data-testid={`card-builder-module-${mod.id}`}>
                      <CardContent className="p-6">
                        <div className="mb-3 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            {statusBadge(mod.status)}
                            {isLibraryModule(mod) && (
                              <Badge variant="outline" className="text-xs" data-testid={`badge-library-${mod.id}`}>
                                <Lock className="mr-1 h-3 w-3" />
                                Library
                              </Badge>
                            )}
                          </div>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {mod.estMinutes} min
                          </span>
                        </div>
                        <h3 className="mb-1 font-semibold">{mod.title}</h3>
                        <p className="mb-4 text-sm text-muted-foreground">Version {mod.version}</p>
                        <div className="flex flex-col gap-2">
                          <Link href={`/app/builder/${mod.id}`}>
                            <Button variant="outline" size="sm" className="w-full" data-testid={`button-edit-module-${mod.id}`}>
                              <Wrench className="mr-2 h-3 w-3" />
                              {isLocked ? "View Module" : mod.status === "DRAFT" ? "Edit Module" : "View / Manage"}
                            </Button>
                          </Link>
                          {canEditModule(mod) && (
                            <div className="flex gap-2">
                              {mod.status === "DRAFT" && (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="outline" size="sm" className="flex-1 text-destructive" data-testid={`button-delete-module-${mod.id}`}>
                                      <Trash2 className="mr-1 h-3 w-3" />
                                      Delete
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Delete Draft Module</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        This will permanently delete "{mod.title}" and all its quiz questions. This cannot be undone.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => deleteModuleMutation.mutate(mod.id)}
                                        data-testid="button-confirm-delete"
                                      >
                                        Delete
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              )}
                              {mod.status === "PUBLISHED" && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => archiveModuleMutation.mutate(mod.id)}
                                  disabled={archiveModuleMutation.isPending}
                                  data-testid={`button-archive-module-${mod.id}`}
                                >
                                  <Archive className="mr-1 h-3 w-3" />
                                  Archive
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center py-16 text-center">
          <FileText className="mb-3 h-10 w-10 text-muted-foreground opacity-50" />
          <p className="mb-1 font-medium">No custom modules yet</p>
          <p className="text-sm text-muted-foreground">Create your first custom training module to get started.</p>
        </div>
      )}
    </div>
  );
}
