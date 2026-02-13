import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Search, Plus, Eye, ToggleLeft, ToggleRight, FileText } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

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

const categoryLabel = (cat: string) =>
  CATEGORIES.find((c) => c.value === cat)?.label ?? cat;

interface TemplateVersion {
  id: string;
  versionNumber: number;
  bodyMarkdown: string | null;
  createdAt: string;
}

interface PolicyTemplateRow {
  id: string;
  title: string;
  category: string;
  description: string | null;
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
  latestVersion: TemplateVersion | null;
}

interface CreateFormValues {
  title: string;
  category: string;
  description: string;
  bodyMarkdown: string;
}

function statusBadge(status: string) {
  switch (status) {
    case "ACTIVE":
      return <Badge variant="default" className="bg-green-600 dark:bg-green-700" data-testid="badge-status-active">Active</Badge>;
    case "INACTIVE":
      return <Badge variant="default" className="bg-yellow-600 dark:bg-yellow-700" data-testid="badge-status-inactive">Inactive</Badge>;
    case "ARCHIVED":
      return <Badge variant="secondary" data-testid="badge-status-archived">Archived</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

export default function AdminPolicyTemplatesPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [createOpen, setCreateOpen] = useState(false);

  const { data: templates, isLoading } = useQuery<PolicyTemplateRow[]>({
    queryKey: ["/api/admin/policy-templates"],
  });

  const form = useForm<CreateFormValues>({
    defaultValues: { title: "", category: "", description: "", bodyMarkdown: "" },
  });

  const createMutation = useMutation({
    mutationFn: async (values: CreateFormValues) => {
      await apiRequest("POST", "/api/admin/policy-templates", values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/policy-templates"] });
      toast({ title: "Template created" });
      setCreateOpen(false);
      form.reset();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, newStatus }: { id: string; newStatus: string }) => {
      await apiRequest("PATCH", `/api/admin/policy-templates/${id}`, { status: newStatus });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/policy-templates"] });
      toast({ title: "Status updated" });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const filtered = (templates ?? []).filter((t) => {
    if (categoryFilter !== "ALL" && t.category !== categoryFilter) return false;
    if (search) {
      return t.title.toLowerCase().includes(search.toLowerCase());
    }
    return true;
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="flex gap-4">
          <Skeleton className="h-10 flex-1" />
          <Skeleton className="h-10 w-[180px]" />
        </div>
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-policy-templates-title">Policy Templates</h1>
          <p className="text-muted-foreground">{filtered.length} template{filtered.length !== 1 ? "s" : ""}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} data-testid="button-new-template">
          <Plus className="mr-2 h-4 w-4" />
          New Template
        </Button>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            data-testid="input-template-search"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[220px]" data-testid="select-category-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Categories</SelectItem>
            {CATEGORIES.map((c) => (
              <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        {filtered.map((template) => (
          <Card key={template.id} data-testid={`card-template-${template.id}`}>
            <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-semibold truncate" data-testid={`text-template-title-${template.id}`}>{template.title}</h3>
                  <p className="text-sm text-muted-foreground truncate" data-testid={`text-template-category-${template.id}`}>
                    {categoryLabel(template.category)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0 flex-wrap">
                {statusBadge(template.status)}
                {template.latestVersion && (
                  <span className="text-sm text-muted-foreground" data-testid={`text-template-version-${template.id}`}>
                    v{template.latestVersion.versionNumber}
                  </span>
                )}
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    const newStatus = template.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
                    toggleMutation.mutate({ id: template.id, newStatus });
                  }}
                  disabled={toggleMutation.isPending || template.status === "ARCHIVED"}
                  data-testid={`button-toggle-status-${template.id}`}
                >
                  {template.status === "ACTIVE" ? (
                    <ToggleRight className="h-4 w-4" />
                  ) : (
                    <ToggleLeft className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate(`/admin/policy-templates/${template.id}`)}
                  data-testid={`button-view-template-${template.id}`}
                >
                  <Eye className="mr-2 h-4 w-4" />
                  View
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-6 text-sm text-muted-foreground flex-wrap">
                {template.description && (
                  <span className="truncate max-w-[400px]">{template.description}</span>
                )}
                <span>Created {new Date(template.createdAt).toLocaleDateString()}</span>
              </div>
            </CardContent>
          </Card>
        ))}
        {filtered.length === 0 && (
          <div className="text-center text-muted-foreground py-8" data-testid="text-no-templates">
            No templates match your filters.
          </div>
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Policy Template</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                rules={{ required: "Title is required" }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g. Notice of Privacy Practices" data-testid="input-create-title" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="category"
                rules={{ required: "Category is required" }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-create-category">
                          <SelectValue placeholder="Select a category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CATEGORIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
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
                      <Textarea {...field} placeholder="Brief description of this policy..." rows={3} data-testid="input-create-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="bodyMarkdown"
                rules={{ required: "Body content is required" }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Body (Markdown)</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        placeholder="# Policy Title&#10;&#10;Enter the policy content here...&#10;&#10;Use merge tags like {{practice_name}} for dynamic content."
                        rows={12}
                        className="font-mono text-sm"
                        data-testid="input-create-body"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} data-testid="button-cancel-create">
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-create">
                  {createMutation.isPending ? "Creating..." : "Create Template"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
