import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createCustomModuleSchema } from "@shared/schema";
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
import { Plus, Clock, ArrowRight, Loader2, Wrench, FileText } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { ModuleTemplate } from "@shared/schema";

type CreateForm = z.infer<typeof createCustomModuleSchema>;

export default function BuilderPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);

  const { data: modules, isLoading } = useQuery<ModuleTemplate[]>({ queryKey: ["/api/builder/modules"] });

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
      default: return <Badge variant="outline">Custom</Badge>;
    }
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
                        <SelectItem value="HIPAA">HIPAA</SelectItem>
                        <SelectItem value="OSHA">OSHA</SelectItem>
                        <SelectItem value="CUSTOM">Custom</SelectItem>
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

      {modules && modules.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((mod) => (
            <Card key={mod.id} className="hover-elevate" data-testid={`card-builder-module-${mod.id}`}>
              <CardContent className="p-6">
                <div className="mb-3 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    {trackBadge(mod.moduleTrack)}
                    {statusBadge(mod.status)}
                  </div>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {mod.estMinutes} min
                  </span>
                </div>
                <h3 className="mb-1 font-semibold">{mod.title}</h3>
                <p className="mb-4 text-sm text-muted-foreground">Version {mod.version}</p>
                <Link href={`/app/builder/${mod.id}`}>
                  <Button variant="outline" size="sm" className="w-full" data-testid={`button-edit-module-${mod.id}`}>
                    <Wrench className="mr-2 h-3 w-3" />
                    {mod.status === "DRAFT" ? "Edit Module" : "View / Manage"}
                  </Button>
                </Link>
              </CardContent>
            </Card>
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
