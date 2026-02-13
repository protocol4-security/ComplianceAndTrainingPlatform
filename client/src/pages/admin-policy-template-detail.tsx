import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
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
import {
  ArrowLeft,
  Edit,
  Plus,
  FileText,
  File,
  CheckCircle,
  XCircle,
  Archive,
  Tag,
  Copy,
} from "lucide-react";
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

const MERGE_TAGS = [
  { tag: "{{practice_name}}", sample: "Sample Dental Practice" },
  { tag: "{{practice_address}}", sample: "123 Main St, Suite 100, Anytown, ST 12345" },
  { tag: "{{practice_phone}}", sample: "(555) 123-4567" },
  { tag: "{{practice_email}}", sample: "info@sampledental.com" },
  { tag: "{{date}}", sample: "February 13, 2026" },
  { tag: "{{year}}", sample: "2026" },
  { tag: "{{policy_title}}", sample: "Privacy Policy" },
  { tag: "{{policy_version}}", sample: "1" },
  { tag: "{{logo}}", sample: "[Practice Logo]" },
];

interface TemplateVersion {
  id: string;
  versionNumber: number;
  bodyMarkdown: string | null;
  fileKey: string | null;
  fileName: string | null;
  createdAt: string;
}

interface TemplateDetail {
  id: string;
  title: string;
  category: string;
  description: string | null;
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
  versions: TemplateVersion[];
}

interface EditFormValues {
  title: string;
  category: string;
  description: string;
}

interface NewVersionFormValues {
  bodyMarkdown: string;
}

function statusBadge(status: string) {
  switch (status) {
    case "ACTIVE":
      return <Badge variant="default" className="bg-green-600 dark:bg-green-700" data-testid="badge-detail-status">Active</Badge>;
    case "INACTIVE":
      return <Badge variant="default" className="bg-yellow-600 dark:bg-yellow-700" data-testid="badge-detail-status">Inactive</Badge>;
    case "ARCHIVED":
      return <Badge variant="secondary" data-testid="badge-detail-status">Archived</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

function renderPreview(markdown: string, title: string, versionNumber: number) {
  let text = markdown;
  MERGE_TAGS.forEach(({ tag, sample }) => {
    text = text.replaceAll(tag, sample);
  });
  if (title) {
    text = text.replaceAll("{{policy_title}}", title);
  }
  text = text.replaceAll("{{policy_version}}", String(versionNumber));
  return text;
}

function highlightMergeTags(text: string) {
  const parts = text.split(/({{[^}]+}})/g);
  return parts.map((part, i) => {
    if (part.match(/^{{[^}]+}}$/)) {
      return (
        <span key={i} className="bg-primary/10 text-primary rounded px-1 font-semibold text-xs">
          {part}
        </span>
      );
    }
    return part;
  });
}

export default function AdminPolicyTemplateDetailPage() {
  const params = useParams<{ templateId: string }>();
  const templateId = params.templateId;
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [newVersionOpen, setNewVersionOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const { data: template, isLoading } = useQuery<TemplateDetail>({
    queryKey: ["/api/admin/policy-templates", templateId],
  });

  const editForm = useForm<EditFormValues>({
    defaultValues: { title: "", category: "", description: "" },
  });

  const versionForm = useForm<NewVersionFormValues>({
    defaultValues: { bodyMarkdown: "" },
  });

  const editMutation = useMutation({
    mutationFn: async (values: EditFormValues) => {
      await apiRequest("PATCH", `/api/admin/policy-templates/${templateId}`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/policy-templates", templateId] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/policy-templates"] });
      toast({ title: "Template updated" });
      setEditOpen(false);
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (newStatus: string) => {
      await apiRequest("PATCH", `/api/admin/policy-templates/${templateId}`, { status: newStatus });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/policy-templates", templateId] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/policy-templates"] });
      toast({ title: "Status updated" });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const versionMutation = useMutation({
    mutationFn: async (values: NewVersionFormValues) => {
      await apiRequest("POST", `/api/admin/policy-templates/${templateId}/versions`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/policy-templates", templateId] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/policy-templates"] });
      toast({ title: "New version created" });
      setNewVersionOpen(false);
      versionForm.reset();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const insertTag = (tag: string) => {
    const textarea = bodyTextareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const current = versionForm.getValues("bodyMarkdown");
    const newValue = current.substring(0, start) + tag + current.substring(end);
    versionForm.setValue("bodyMarkdown", newValue);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + tag.length, start + tag.length);
    }, 0);
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-9 w-9" />
          <Skeleton className="h-8 w-64" />
        </div>
        <Skeleton className="h-40" />
        <Skeleton className="h-60" />
      </div>
    );
  }

  if (!template) {
    return (
      <div className="p-6">
        <p className="text-muted-foreground" data-testid="text-template-not-found">Template not found.</p>
      </div>
    );
  }

  const versions = [...(template.versions ?? [])].sort(
    (a, b) => b.versionNumber - a.versionNumber
  );
  const selectedVersion = selectedVersionId
    ? versions.find((v) => v.id === selectedVersionId)
    : versions[0] ?? null;

  const openEdit = () => {
    editForm.reset({
      title: template.title,
      category: template.category,
      description: template.description ?? "",
    });
    setEditOpen(true);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-4 flex-wrap">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate("/admin/policy-templates")}
          data-testid="button-back-templates"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold truncate" data-testid="text-template-detail-title">
              {template.title}
            </h1>
            {statusBadge(template.status)}
          </div>
          <p className="text-sm text-muted-foreground" data-testid="text-template-detail-category">
            {categoryLabel(template.category)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <h2 className="font-semibold">Template Info</h2>
              <Button variant="outline" size="icon" onClick={openEdit} data-testid="button-edit-template">
                <Edit className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <p className="text-xs text-muted-foreground">Title</p>
                <p className="text-sm font-medium">{template.title}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Category</p>
                <p className="text-sm">{categoryLabel(template.category)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Description</p>
                <p className="text-sm">{template.description || "No description"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Created</p>
                <p className="text-sm">{new Date(template.createdAt).toLocaleDateString()}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <h2 className="font-semibold">Status Actions</h2>
            </CardHeader>
            <CardContent className="flex gap-2 flex-wrap">
              {template.status !== "ACTIVE" && (
                <Button
                  variant="outline"
                  onClick={() => statusMutation.mutate("ACTIVE")}
                  disabled={statusMutation.isPending}
                  data-testid="button-activate"
                >
                  <CheckCircle className="mr-2 h-4 w-4" />
                  Activate
                </Button>
              )}
              {template.status !== "INACTIVE" && template.status !== "ARCHIVED" && (
                <Button
                  variant="outline"
                  onClick={() => statusMutation.mutate("INACTIVE")}
                  disabled={statusMutation.isPending}
                  data-testid="button-deactivate"
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  Deactivate
                </Button>
              )}
              {template.status !== "ARCHIVED" && (
                <Button
                  variant="outline"
                  onClick={() => statusMutation.mutate("ARCHIVED")}
                  disabled={statusMutation.isPending}
                  data-testid="button-archive"
                >
                  <Archive className="mr-2 h-4 w-4" />
                  Archive
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <h2 className="font-semibold">Versions</h2>
              <Button onClick={() => setNewVersionOpen(true)} data-testid="button-new-version">
                <Plus className="mr-2 h-4 w-4" />
                New Version
              </Button>
            </CardHeader>
            <CardContent>
              {versions.length === 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="text-no-versions">No versions yet.</p>
              ) : (
                <div className="space-y-2">
                  {versions.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVersionId(v.id)}
                      className={`w-full text-left rounded-md p-3 text-sm transition-colors ${
                        selectedVersion?.id === v.id
                          ? "bg-primary/10 border border-primary/20"
                          : "hover-elevate"
                      }`}
                      data-testid={`button-version-${v.versionNumber}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">v{v.versionNumber}</span>
                        <div className="flex items-center gap-1 text-muted-foreground">
                          {v.bodyMarkdown ? (
                            <FileText className="h-3 w-3" />
                          ) : v.fileKey ? (
                            <File className="h-3 w-3" />
                          ) : null}
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {new Date(v.createdAt).toLocaleDateString()}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <h2 className="font-semibold">
                {selectedVersion
                  ? `Version ${selectedVersion.versionNumber} Preview`
                  : "No Version Selected"}
              </h2>
              {selectedVersion?.bodyMarkdown && (
                <div className="flex gap-2">
                  <Button
                    variant={previewMode ? "default" : "outline"}
                    onClick={() => setPreviewMode(true)}
                    data-testid="button-preview-rendered"
                  >
                    Preview
                  </Button>
                  <Button
                    variant={!previewMode ? "default" : "outline"}
                    onClick={() => setPreviewMode(false)}
                    data-testid="button-preview-raw"
                  >
                    Raw
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              {!selectedVersion ? (
                <p className="text-muted-foreground text-sm">Create a version to see content here.</p>
              ) : selectedVersion.bodyMarkdown ? (
                <div className="rounded-md border p-4 overflow-auto max-h-[600px]">
                  {previewMode ? (
                    <pre
                      className="whitespace-pre-wrap font-sans text-sm leading-relaxed"
                      data-testid="text-version-preview"
                    >
                      {renderPreview(
                        selectedVersion.bodyMarkdown,
                        template.title,
                        selectedVersion.versionNumber
                      )}
                    </pre>
                  ) : (
                    <pre
                      className="whitespace-pre-wrap font-mono text-sm leading-relaxed"
                      data-testid="text-version-raw"
                    >
                      {highlightMergeTags(selectedVersion.bodyMarkdown)}
                    </pre>
                  )}
                </div>
              ) : selectedVersion.fileName ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <File className="h-4 w-4" />
                  <span>{selectedVersion.fileName}</span>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">No content in this version.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Template</DialogTitle>
          </DialogHeader>
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit((v) => editMutation.mutate(v))} className="space-y-4">
              <FormField
                control={editForm.control}
                name="title"
                rules={{ required: "Title is required" }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input {...field} data-testid="input-edit-title" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="category"
                rules={{ required: "Category is required" }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-edit-category">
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
                control={editForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea {...field} rows={3} data-testid="input-edit-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditOpen(false)} data-testid="button-cancel-edit">
                  Cancel
                </Button>
                <Button type="submit" disabled={editMutation.isPending} data-testid="button-submit-edit">
                  {editMutation.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={newVersionOpen} onOpenChange={setNewVersionOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Version</DialogTitle>
          </DialogHeader>
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-2">
              <Tag className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">Available Merge Tags</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {MERGE_TAGS.map(({ tag }) => (
                <Button
                  key={tag}
                  type="button"
                  variant="outline"
                  className="text-xs font-mono"
                  onClick={() => insertTag(tag)}
                  data-testid={`button-insert-tag-${tag.replace(/[{}]/g, "")}`}
                >
                  <Copy className="mr-1 h-3 w-3" />
                  {tag}
                </Button>
              ))}
            </div>
          </div>
          <Form {...versionForm}>
            <form onSubmit={versionForm.handleSubmit((v) => versionMutation.mutate(v))} className="space-y-4">
              <FormField
                control={versionForm.control}
                name="bodyMarkdown"
                rules={{ required: "Body content is required" }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Body (Markdown)</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        ref={(el) => {
                          bodyTextareaRef.current = el;
                          if (typeof field.ref === "function") field.ref(el);
                        }}
                        placeholder="# Policy Title&#10;&#10;Enter the policy content here...&#10;&#10;Use merge tags like {{practice_name}} for dynamic content."
                        rows={16}
                        className="font-mono text-sm"
                        data-testid="input-version-body"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setNewVersionOpen(false)} data-testid="button-cancel-version">
                  Cancel
                </Button>
                <Button type="submit" disabled={versionMutation.isPending} data-testid="button-submit-version">
                  {versionMutation.isPending ? "Creating..." : "Create Version"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
