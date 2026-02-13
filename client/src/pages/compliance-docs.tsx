import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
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
  FileText,
  Plus,
  Eye,
  Search,
  ArrowRight,
  BookOpen,
  Import,
  AlertTriangle,
} from "lucide-react";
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

const REQUIRED_KEYS = new Set(MINIMUM_REQUIRED_POLICIES.map(p => p.key));

function getCategoryLabel(category: string) {
  return CATEGORIES.find((c) => c.value === category)?.label || category;
}

function isRequiredPolicy(requirementKey: string | null | undefined, category: string) {
  if (requirementKey && REQUIRED_KEYS.has(requirementKey)) return true;
  if (REQUIRED_KEYS.has(category)) return true;
  return false;
}

function statusBadge(status: string) {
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

interface ComplianceDoc {
  id: string;
  title: string;
  category: string;
  description: string | null;
  requirementKey: string | null;
  status: string;
  sourceTemplateId: string | null;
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
}

const newDocSchema = z.object({
  title: z.string().min(1, "Title is required"),
  category: z.string().min(1, "Category is required"),
  description: z.string().optional(),
});

type NewDocForm = z.infer<typeof newDocSchema>;

export default function ComplianceDocsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showNewDocDialog, setShowNewDocDialog] = useState(false);

  const isAdmin =
    user?.role === "OWNER" ||
    user?.role === "OFFICE_ADMIN" ||
    user?.role === "COMPLIANCE_OFFICER";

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
      toast({ title: "Policy created from template" });
      navigate(`/app/docs/${data.id}`);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const filteredDocs = (docs || []).filter((doc) => {
    if (search && !doc.title.toLowerCase().includes(search.toLowerCase())) return false;
    if (categoryFilter !== "all" && doc.category !== categoryFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6 p-6" data-testid="page-compliance-docs">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">
            Compliance Documents
          </h1>
          <p className="text-muted-foreground">
            Manage your office policies and compliance documents
          </p>
        </div>
      </div>

      <Tabs defaultValue="policies" data-testid="tabs-docs">
        <TabsList>
          <TabsTrigger value="policies" data-testid="tab-policies">Office Policies</TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="templates" data-testid="tab-templates">Policy Templates</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="policies" className="space-y-4 mt-4">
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
                              {isRequiredPolicy(doc.requirementKey, doc.category) && (
                                <Badge variant="secondary" className="text-xs no-default-hover-elevate no-default-active-elevate" data-testid={`badge-required-${doc.id}`}>
                                  Required
                                </Badge>
                              )}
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
                          {statusBadge(doc.status)}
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
                {templates.map((tpl) => (
                  <Card key={tpl.id} data-testid={`card-template-${tpl.id}`}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium" data-testid={`text-template-title-${tpl.id}`}>
                              {tpl.title}
                            </p>
                            <Badge variant="outline">{getCategoryLabel(tpl.category)}</Badge>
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
                ))}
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
