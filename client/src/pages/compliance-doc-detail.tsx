import { useState, useRef, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation, Link } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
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
  DialogDescription,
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
  ArrowLeft,
  FileText,
  Upload,
  Download,
  Eye,
  Edit,
  Check,
  Plus,
  Send,
  Users,
  Calendar,
  Code,
  BookOpen,
  Tag,
  UserPlus,
  CalendarClock,
  Trash2,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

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

const MERGE_TAGS = [
  "{{practice_name}}",
  "{{practice_address}}",
  "{{practice_phone}}",
  "{{practice_email}}",
  "{{date}}",
  "{{year}}",
  "{{policy_title}}",
  "{{policy_version}}",
  "{{logo}}",
];

function buildMergeTagValues(org?: any, docTitle?: string, versionNumber?: number): Record<string, string> {
  return {
    "{{practice_name}}": org?.name || "Practice Name",
    "{{practice_address}}": org?.address || "Address",
    "{{practice_phone}}": org?.phone || "Phone",
    "{{practice_email}}": org?.email || "Email",
    "{{date}}": new Date().toLocaleDateString(),
    "{{year}}": new Date().getFullYear().toString(),
    "{{policy_title}}": docTitle || "Policy Title",
    "{{policy_version}}": String(versionNumber || 1),
    "{{logo}}": org?.logoKey ? "___LOGO_PLACEHOLDER___" : "",
  };
}

function getCategoryLabel(category: string) {
  return CATEGORIES.find((c) => c.value === category)?.label || category;
}

function renderMarkdownToHtml(markdown: string): string {
  let html = markdown;
  html = html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  html = html.replace(/^### (.+)$/gm, '<h3 class="text-lg font-semibold mt-6 mb-2">$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2 class="text-xl font-bold mt-8 mb-3">$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h1 class="text-2xl font-bold mt-8 mb-4">$1</h1>');
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, "<em>$1</em>");
  html = html.replace(/^- (.+)$/gm, '<li class="ml-4 list-disc">$1</li>');
  html = html.replace(/(<li[^>]*>.*<\/li>\n?)+/g, (match) => `<ul class="my-2 space-y-1">${match}</ul>`);
  html = html.replace(/^---$/gm, '<hr class="my-4 border-t" />');
  const blocks = html.split(/\n\n+/);
  html = blocks
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return "";
      if (
        trimmed.startsWith("<h1") ||
        trimmed.startsWith("<h2") ||
        trimmed.startsWith("<h3") ||
        trimmed.startsWith("<ul") ||
        trimmed.startsWith("<hr")
      ) {
        return trimmed;
      }
      return `<p class="mb-3 leading-relaxed">${trimmed.replace(/\n/g, "<br />")}</p>`;
    })
    .join("\n");
  html = html.replace(/___LOGO_PLACEHOLDER___/g, '<img src="/api/org/logo" alt="Practice Logo" style="max-height:60px;" />');
  return html;
}

interface MyDocAssignment {
  id: string;
  documentVersionId: string;
  assignedToUserId: string;
  assignedByUserId: string;
  dueAt: string | null;
  status: string;
  createdAt: string;
  documentId?: string;
  documentTitle?: string;
  versionNumber?: number;
  category?: string;
}

function docStatusBadge(status: string) {
  switch (status) {
    case "PUBLISHED":
      return (
        <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 no-default-hover-elevate no-default-active-elevate" data-testid="badge-doc-status">
          Published
        </Badge>
      );
    case "ARCHIVED":
      return <Badge variant="outline" className="text-muted-foreground" data-testid="badge-doc-status">Archived</Badge>;
    default:
      return <Badge variant="secondary" data-testid="badge-doc-status">Draft</Badge>;
  }
}

interface DocVersion {
  id: string;
  documentId: string;
  versionNumber: number;
  bodyMarkdown: string | null;
  fileKey: string | null;
  fileName: string | null;
  fileMimeType: string | null;
  fileSize: number | null;
  publishedAt: string | null;
  createdByUserId: string;
  createdAt: string;
}

interface DocDetail {
  id: string;
  orgId: string;
  title: string;
  category: string;
  description: string | null;
  status: string;
  sourceTemplateId: string | null;
  sourceTemplateVersionId: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  versions: DocVersion[];
}

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface DocAssignment {
  id: string;
  documentVersionId: string;
  assignedToUserId: string;
  assignedToName?: string;
  status: string;
  dueAt: string | null;
  createdAt: string;
}

const editDocSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  status: z.string(),
  requireAnnualAck: z.boolean().optional(),
  assignOnHire: z.boolean().optional(),
});

const textVersionSchema = z.object({
  bodyMarkdown: z.string().min(1, "Content is required"),
});

export default function ComplianceDocDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [showTextVersionDialog, setShowTextVersionDialog] = useState(false);
  const [showAssignDialog, setShowAssignDialog] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [deletingVersionId, setDeletingVersionId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [assignMode, setAssignMode] = useState<"office" | "roles" | "users">("office");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [assignDueDate, setAssignDueDate] = useState("");
  const [assignStep, setAssignStep] = useState<"select" | "confirm">("select");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const isAdmin =
    user?.role === "OWNER" ||
    user?.role === "OFFICE_ADMIN" ||
    user?.role === "COMPLIANCE_OFFICER";

  const readonlyParam = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("readonly") === "1";
  }, []);

  const isReadOnly = readonlyParam || !isAdmin;

  const [showAckDialog, setShowAckDialog] = useState(false);
  const [ackChecked, setAckChecked] = useState(false);

  const { data: orgData } = useQuery<{ org: any; staff: any[] }>({
    queryKey: ["/api/org"],
  });

  const { data: doc, isLoading } = useQuery<DocDetail>({
    queryKey: ["/api/compliance-docs", id],
  });

  const { data: myAssignments } = useQuery<MyDocAssignment[]>({
    queryKey: ["/api/doc-assignments/mine"],
    enabled: isReadOnly,
  });

  const latestPublishedVersion = doc?.versions
    ?.filter((v) => v.publishedAt)
    .sort((a, b) => b.versionNumber - a.versionNumber)[0];

  const selectedVersion = selectedVersionId
    ? doc?.versions?.find((v) => v.id === selectedVersionId)
    : doc?.versions?.sort((a, b) => b.versionNumber - a.versionNumber)[0];

  const assignmentsVersionId = latestPublishedVersion?.id;

  const { data: assignments } = useQuery<DocAssignment[]>({
    queryKey: ["/api/compliance-doc-versions", assignmentsVersionId, "assignments"],
    enabled: !!assignmentsVersionId && isAdmin,
  });

  const { data: staffList } = useQuery<StaffMember[]>({
    queryKey: ["/api/staff"],
    enabled: isAdmin && showAssignDialog,
  });

  const editForm = useForm<z.infer<typeof editDocSchema>>({
    resolver: zodResolver(editDocSchema),
    defaultValues: { title: "", description: "", status: "DRAFT", requireAnnualAck: false, assignOnHire: false },
  });

  const textVersionForm = useForm<z.infer<typeof textVersionSchema>>({
    resolver: zodResolver(textVersionSchema),
    defaultValues: { bodyMarkdown: "" },
  });

  const updateDocMutation = useMutation({
    mutationFn: async (values: z.infer<typeof editDocSchema>) => {
      await apiRequest("PATCH", `/api/compliance-docs/${id}`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      toast({ title: "Document updated" });
      setShowEditDialog(false);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const toggleDocSettingMutation = useMutation({
    mutationFn: async (values: { assignOnHire?: boolean; requireAnnualAck?: boolean }) => {
      await apiRequest("PATCH", `/api/compliance-docs/${id}`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const createTextVersionMutation = useMutation({
    mutationFn: async (values: z.infer<typeof textVersionSchema>) => {
      await apiRequest("POST", `/api/compliance-docs/${id}/versions`, values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs", id] });
      toast({ title: "New version created" });
      setShowTextVersionDialog(false);
      textVersionForm.reset();
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const uploadVersionMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/compliance-docs/${id}/versions/upload`, {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || "Upload failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs", id] });
      toast({ title: "Version uploaded" });
      setShowUploadDialog(false);
      setUploadFile(null);
    },
    onError: (err: any) => {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    },
  });

  const publishVersionMutation = useMutation({
    mutationFn: async (versionId: string) => {
      await apiRequest("PATCH", `/api/compliance-doc-versions/${versionId}/publish`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      toast({ title: "Version published" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteVersionMutation = useMutation({
    mutationFn: async (versionId: string) => {
      setDeletingVersionId(versionId);
      await apiRequest("DELETE", `/api/compliance-doc-versions/${versionId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      setSelectedVersionId(null);
      setDeletingVersionId(null);
      toast({ title: "Version deleted" });
    },
    onError: (err: any) => {
      setDeletingVersionId(null);
      toast({ title: "Cannot delete version", description: err.message, variant: "destructive" });
    },
  });

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!assignmentsVersionId) throw new Error("No published version to assign");
      const body: any = {};
      if (assignMode === "office") {
        body.entireOffice = true;
      } else if (assignMode === "roles") {
        body.roles = selectedRoles;
      } else {
        body.userIds = selectedUserIds;
      }
      if (assignDueDate) body.dueAt = assignDueDate;
      await apiRequest("POST", `/api/compliance-doc-versions/${assignmentsVersionId}/assign`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-doc-versions", assignmentsVersionId, "assignments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      toast({ title: "Acknowledgment assigned" });
      setShowAssignDialog(false);
      setSelectedUserIds([]);
      setSelectedRoles([]);
      setAssignDueDate("");
      setAssignStep("select");
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const ROLE_OPTIONS = [
    { value: "OWNER", label: "Owner" },
    { value: "OFFICE_ADMIN", label: "Office Admin" },
    { value: "COMPLIANCE_OFFICER", label: "Compliance Officer" },
    { value: "STAFF", label: "Staff" },
  ];

  function getAssignmentSummary() {
    if (assignMode === "office") return "Entire Office (all active staff)";
    if (assignMode === "roles") return `Roles: ${selectedRoles.map(r => ROLE_OPTIONS.find(o => o.value === r)?.label || r).join(", ")}`;
    return `${selectedUserIds.length} individual user${selectedUserIds.length !== 1 ? "s" : ""}`;
  }

  function canProceedToConfirm() {
    if (assignMode === "office") return true;
    if (assignMode === "roles") return selectedRoles.length > 0;
    return selectedUserIds.length > 0;
  }

  function openEditDialog() {
    if (doc) {
      editForm.reset({
        title: doc.title,
        description: doc.description || "",
        status: doc.status,
        requireAnnualAck: doc.requireAnnualAck ?? false,
        assignOnHire: doc.assignOnHire ?? false,
      });
    }
    setShowEditDialog(true);
  }

  function replaceMergeTags(text: string) {
    const mergeValues = buildMergeTagValues(
      orgData?.org,
      doc?.title,
      selectedVersion?.versionNumber || latestPublishedVersion?.versionNumber
    );
    let result = text;
    for (const [tag, value] of Object.entries(mergeValues)) {
      result = result.replaceAll(tag, value);
    }
    return result;
  }

  const pendingAssignment = useMemo(() => {
    if (!myAssignments || !id) return null;
    return myAssignments.find(
      (a) => a.documentId === id && a.status !== "ACKNOWLEDGED"
    ) || null;
  }, [myAssignments, id]);

  const ackFromDetailMutation = useMutation({
    mutationFn: async (assignmentId: string) => {
      await apiRequest("POST", `/api/doc-assignments/${assignmentId}/acknowledge`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/doc-assignments/mine"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      toast({ title: "Document acknowledged" });
      setShowAckDialog(false);
      setAckChecked(false);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!doc) return null;

  const assignedCount = assignments?.length || 0;
  const acknowledgedCount = assignments?.filter((a) => a.status === "ACKNOWLEDGED").length || 0;
  const overdueCount = assignments?.filter((a) => a.status === "OVERDUE").length || 0;

  if (isReadOnly) {
    const publishedContent = latestPublishedVersion?.bodyMarkdown
      ? replaceMergeTags(latestPublishedVersion.bodyMarkdown)
      : null;
    const renderedHtml = publishedContent ? renderMarkdownToHtml(publishedContent) : null;

    return (
      <div className="space-y-6 p-6" data-testid="page-doc-detail-readonly">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(readonlyParam ? "/app/docs/assigned" : "/app/docs")}
            data-testid="button-back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold" data-testid="text-doc-title">
                {doc.title}
              </h1>
              <Badge variant="outline" data-testid="badge-doc-category">
                {getCategoryLabel(doc.category)}
              </Badge>
            </div>
            {doc.description && (
              <p className="text-sm text-muted-foreground mt-1" data-testid="text-doc-description">
                {doc.description}
              </p>
            )}
          </div>
        </div>

        <Card data-testid="card-readonly-content">
          <CardContent className="p-6">
            {renderedHtml ? (
              <div
                className="text-sm"
                data-testid="text-readonly-content"
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />
            ) : latestPublishedVersion?.fileName ? (
              <div className="flex items-center gap-3" data-testid="text-file-only">
                <FileText className="h-5 w-5 text-muted-foreground" />
                <span className="text-sm">{latestPublishedVersion.fileName}</span>
                <a
                  href={`/api/compliance-doc-versions/${latestPublishedVersion.id}/download`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button size="sm" variant="outline" data-testid="button-download-readonly">
                    <Download className="h-4 w-4 mr-1" />
                    Download
                  </Button>
                </a>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground" data-testid="text-no-published-content">
                No published content available for this document.
              </p>
            )}
          </CardContent>
        </Card>

        {pendingAssignment && (
          <Card data-testid="card-acknowledge-prompt">
            <CardContent className="p-6 flex flex-col items-center gap-4">
              <p className="text-sm text-muted-foreground text-center">
                You have been assigned to acknowledge this document.
              </p>
              <Button
                onClick={() => {
                  setShowAckDialog(true);
                  setAckChecked(false);
                }}
                data-testid="button-acknowledge-doc"
              >
                <Check className="h-4 w-4 mr-2" />
                Acknowledge this Document
              </Button>
            </CardContent>
          </Card>
        )}

        <Dialog
          open={showAckDialog}
          onOpenChange={(open) => {
            if (!open) {
              setShowAckDialog(false);
              setAckChecked(false);
            }
          }}
        >
          <DialogContent data-testid="dialog-acknowledge-detail">
            <DialogHeader>
              <DialogTitle>Acknowledge Document</DialogTitle>
              <DialogDescription>{doc.title}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <p className="text-sm" data-testid="text-ack-statement">
                I acknowledge that I have read and understand this document.
              </p>
              <label className="flex items-start gap-3 cursor-pointer">
                <Checkbox
                  checked={ackChecked}
                  onCheckedChange={(checked) => setAckChecked(!!checked)}
                  data-testid="checkbox-acknowledge-detail"
                />
                <span className="text-sm">
                  I confirm that I have read and understood the contents of this document.
                </span>
              </label>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowAckDialog(false);
                  setAckChecked(false);
                }}
                data-testid="button-cancel-acknowledge-detail"
              >
                Cancel
              </Button>
              <Button
                onClick={() => pendingAssignment && ackFromDetailMutation.mutate(pendingAssignment.id)}
                disabled={!ackChecked || ackFromDetailMutation.isPending}
                data-testid="button-submit-acknowledge-detail"
              >
                <Check className="h-4 w-4 mr-2" />
                Acknowledge
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6" data-testid="page-doc-detail">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate("/app/docs")}
          data-testid="button-back"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold" data-testid="text-doc-title">
              {doc.title}
            </h1>
            {docStatusBadge(doc.status)}
          </div>
        </div>
        {isAdmin && (
          <Button variant="outline" onClick={openEditDialog} data-testid="button-edit-doc">
            <Edit className="h-4 w-4 mr-2" />
            Edit
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card data-testid="card-doc-info">
            <CardContent className="p-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" data-testid="badge-doc-category">
                    {getCategoryLabel(doc.category)}
                  </Badge>
                  {doc.sourceTemplateId && (
                    <Badge variant="secondary" data-testid="badge-from-template">
                      <BookOpen className="h-3 w-3 mr-1" />
                      From Template
                    </Badge>
                  )}
                </div>
                {doc.description && (
                  <p className="text-sm text-muted-foreground" data-testid="text-doc-description">
                    {doc.description}
                  </p>
                )}
                <div className="text-xs text-muted-foreground">
                  Created: {new Date(doc.createdAt).toLocaleDateString()}
                </div>
                {isAdmin && (
                  <div className="flex flex-col gap-3 pt-3 border-t">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={doc.assignOnHire ?? false}
                        onCheckedChange={(checked) =>
                          toggleDocSettingMutation.mutate({ assignOnHire: !!checked })
                        }
                        disabled={toggleDocSettingMutation.isPending}
                        data-testid="toggle-assign-on-hire"
                      />
                      <div className="flex items-center gap-2">
                        <UserPlus className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <span className="text-sm font-medium">Assign on Hire</span>
                          <p className="text-xs text-muted-foreground">Automatically assign to new staff when added</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={doc.requireAnnualAck ?? false}
                        onCheckedChange={(checked) =>
                          toggleDocSettingMutation.mutate({ requireAnnualAck: !!checked })
                        }
                        disabled={toggleDocSettingMutation.isPending}
                        data-testid="toggle-require-annual-ack"
                      />
                      <div className="flex items-center gap-2">
                        <CalendarClock className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <span className="text-sm font-medium">Require Annual Re-Acknowledgement</span>
                          <p className="text-xs text-muted-foreground">Staff must re-acknowledge each calendar year</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {selectedVersion && (
            <Card data-testid="card-content-preview">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <div>
                  <h3 className="font-semibold">
                    Content Preview — v{selectedVersion.versionNumber}
                  </h3>
                </div>
                {selectedVersion.bodyMarkdown && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewMode(!previewMode)}
                    data-testid="button-toggle-preview"
                  >
                    {previewMode ? (
                      <>
                        <Code className="h-4 w-4 mr-1" />
                        Raw
                      </>
                    ) : (
                      <>
                        <Eye className="h-4 w-4 mr-1" />
                        Preview
                      </>
                    )}
                  </Button>
                )}
              </CardHeader>
              <CardContent className="pt-2">
                {selectedVersion.bodyMarkdown ? (
                  previewMode ? (
                    <div
                      className="rounded-md border p-4 text-sm prose prose-sm dark:prose-invert max-w-none"
                      data-testid="text-content-preview"
                      dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(replaceMergeTags(selectedVersion.bodyMarkdown)) }}
                    />
                  ) : (
                    <div
                      className="rounded-md border p-4 text-sm whitespace-pre-wrap font-mono"
                      data-testid="text-content-preview"
                    >
                      {selectedVersion.bodyMarkdown}
                    </div>
                  )
                ) : selectedVersion.fileName ? (
                  <div className="flex items-center gap-3" data-testid="text-file-only">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                    <span className="text-sm">{selectedVersion.fileName}</span>
                    <a
                      href={`/api/compliance-doc-versions/${selectedVersion.id}/download`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button size="sm" variant="outline" data-testid="button-download-preview">
                        <Download className="h-4 w-4 mr-1" />
                        Download
                      </Button>
                    </a>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No content available for this version.</p>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card data-testid="card-versions">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <h3 className="font-semibold">Versions</h3>
              {isAdmin && (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowUploadDialog(true)}
                    data-testid="button-upload-version"
                  >
                    <Upload className="h-4 w-4 mr-1" />
                    Upload
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowTextVersionDialog(true)}
                    data-testid="button-text-version"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Text
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="pt-2">
              {doc.versions.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No versions yet. Create the first version.
                </p>
              ) : (
                <div className="space-y-2">
                  {[...doc.versions]
                    .sort((a, b) => b.versionNumber - a.versionNumber)
                    .map((version) => (
                      <div
                        key={version.id}
                        className={`rounded-md border p-3 cursor-pointer transition-colors ${
                          selectedVersion?.id === version.id
                            ? "border-primary bg-primary/5"
                            : "hover-elevate"
                        }`}
                        onClick={() => setSelectedVersionId(version.id)}
                        data-testid={`version-item-${version.id}`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm" data-testid={`text-version-number-${version.id}`}>
                              v{version.versionNumber}
                            </span>
                            {version.bodyMarkdown && (
                              <Badge variant="outline" className="text-xs">
                                <Code className="h-3 w-3 mr-1" />
                                Text
                              </Badge>
                            )}
                            {version.fileName && (
                              <Badge variant="outline" className="text-xs">
                                <FileText className="h-3 w-3 mr-1" />
                                File
                              </Badge>
                            )}
                            {version.publishedAt && (
                              <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 text-xs no-default-hover-elevate no-default-active-elevate">
                                <Check className="h-3 w-3 mr-1" />
                                Published
                              </Badge>
                            )}
                          </div>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          Created: {new Date(version.createdAt).toLocaleDateString()}
                          {version.publishedAt && (
                            <> | Published: {new Date(version.publishedAt).toLocaleDateString()}</>
                          )}
                        </div>
                        {version.fileName && (
                          <div className="text-xs text-muted-foreground mt-0.5 truncate">
                            {version.fileName}
                          </div>
                        )}
                        <div className="flex items-center gap-1 mt-2 flex-wrap">
                          {!version.publishedAt && isAdmin && (
                            <Button
                              size="sm"
                              variant="default"
                              onClick={(e) => {
                                e.stopPropagation();
                                publishVersionMutation.mutate(version.id);
                              }}
                              disabled={publishVersionMutation.isPending}
                              data-testid={`button-publish-${version.id}`}
                            >
                              <Check className="h-3 w-3 mr-1" />
                              Publish
                            </Button>
                          )}
                          {version.fileName && (
                            <a
                              href={`/api/compliance-doc-versions/${version.id}/download`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Button size="sm" variant="outline" data-testid={`button-download-${version.id}`}>
                                <Download className="h-3 w-3 mr-1" />
                                Download
                              </Button>
                            </a>
                          )}
                          {isAdmin && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm(`Delete version v${version.versionNumber}? This cannot be undone.`)) {
                                  deleteVersionMutation.mutate(version.id);
                                }
                              }}
                              disabled={deletingVersionId !== null}
                              data-testid={`button-delete-version-${version.id}`}
                            >
                              {deletingVersionId === version.id ? (
                                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                              ) : (
                                <Trash2 className="h-3 w-3 mr-1" />
                              )}
                              Delete
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>

          {isAdmin && (
            <Card data-testid="card-assignments">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <h3 className="font-semibold">Acknowledgments</h3>
                <Button
                  size="sm"
                  onClick={() => setShowAssignDialog(true)}
                  disabled={!latestPublishedVersion}
                  data-testid="button-assign-ack"
                >
                  <Send className="h-4 w-4 mr-1" />
                  Assign
                </Button>
              </CardHeader>
              <CardContent className="pt-2">
                {!latestPublishedVersion ? (
                  <p className="text-sm text-muted-foreground py-2">
                    Publish a version before assigning acknowledgments.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-md border p-2">
                        <p className="text-lg font-bold" data-testid="text-assigned-count">{assignedCount}</p>
                        <p className="text-xs text-muted-foreground">Assigned</p>
                      </div>
                      <div className="rounded-md border p-2">
                        <p className="text-lg font-bold text-green-600 dark:text-green-400" data-testid="text-ack-count">{acknowledgedCount}</p>
                        <p className="text-xs text-muted-foreground">Acknowledged</p>
                      </div>
                      <div className="rounded-md border p-2">
                        <p className="text-lg font-bold text-red-600 dark:text-red-400" data-testid="text-overdue-count">{overdueCount}</p>
                        <p className="text-xs text-muted-foreground">Overdue</p>
                      </div>
                    </div>
                    {assignments && assignments.length > 0 && (
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {assignments.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-center justify-between gap-2 rounded-md px-3 py-1.5 text-sm bg-muted/50"
                            data-testid={`assignment-${a.id}`}
                          >
                            <span className="truncate">{a.assignedToName || a.assignedToUserId}</span>
                            <Badge
                              variant={a.status === "ACKNOWLEDGED" ? "default" : a.status === "OVERDUE" ? "destructive" : "secondary"}
                              className={a.status === "ACKNOWLEDGED" ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 no-default-hover-elevate no-default-active-elevate" : ""}
                            >
                              {a.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent data-testid="dialog-edit-doc">
          <DialogHeader>
            <DialogTitle>Edit Document</DialogTitle>
          </DialogHeader>
          <Form {...editForm}>
            <form
              onSubmit={editForm.handleSubmit((values) => updateDocMutation.mutate(values))}
              className="space-y-4"
            >
              <FormField
                control={editForm.control}
                name="title"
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
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea {...field} data-testid="input-edit-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-edit-status">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="DRAFT">Draft</SelectItem>
                        <SelectItem value="PUBLISHED">Published</SelectItem>
                        <SelectItem value="ARCHIVED">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="requireAnnualAck"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        data-testid="checkbox-require-annual-ack"
                      />
                    </FormControl>
                    <div>
                      <FormLabel className="text-sm font-medium">Require Annual Re-Acknowledgement</FormLabel>
                      <p className="text-xs text-muted-foreground">Staff must re-acknowledge this document each calendar year</p>
                    </div>
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="assignOnHire"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        data-testid="checkbox-assign-on-hire"
                      />
                    </FormControl>
                    <div>
                      <FormLabel className="text-sm font-medium">Assign on Hire</FormLabel>
                      <p className="text-xs text-muted-foreground">Automatically assign this document to new staff members when they are added</p>
                    </div>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)} data-testid="button-cancel-edit">
                  Cancel
                </Button>
                <Button type="submit" disabled={updateDocMutation.isPending} data-testid="button-save-edit">
                  Save Changes
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
        <DialogContent data-testid="dialog-upload-version">
          <DialogHeader>
            <DialogTitle>Upload New Version</DialogTitle>
            <DialogDescription>Upload a PDF or DOCX file as a new version of this document.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.doc"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="block w-full text-sm file:mr-4 file:rounded-md file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary-foreground"
              data-testid="input-upload-file"
            />
            {uploadFile && (
              <p className="text-sm text-muted-foreground">
                Selected: {uploadFile.name} ({(uploadFile.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowUploadDialog(false);
                setUploadFile(null);
              }}
              data-testid="button-cancel-upload"
            >
              Cancel
            </Button>
            <Button
              onClick={() => uploadFile && uploadVersionMutation.mutate(uploadFile)}
              disabled={!uploadFile || uploadVersionMutation.isPending}
              data-testid="button-submit-upload"
            >
              <Upload className="h-4 w-4 mr-2" />
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showTextVersionDialog} onOpenChange={setShowTextVersionDialog}>
        <DialogContent className="max-w-2xl" data-testid="dialog-text-version">
          <DialogHeader>
            <DialogTitle>Create Text Version</DialogTitle>
            <DialogDescription>Write or paste markdown content for a new version.</DialogDescription>
          </DialogHeader>
          <Form {...textVersionForm}>
            <form
              onSubmit={textVersionForm.handleSubmit((values) =>
                createTextVersionMutation.mutate(values)
              )}
              className="space-y-4"
            >
              <div className="flex items-start gap-2 rounded-md border p-3 bg-muted/50">
                <Tag className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-medium mb-1">Available Merge Tags</p>
                  <div className="flex flex-wrap gap-1">
                    {MERGE_TAGS.map((tag) => (
                      <Badge
                        key={tag}
                        variant="outline"
                        className="text-xs font-mono cursor-pointer"
                        onClick={() => {
                          const current = textVersionForm.getValues("bodyMarkdown");
                          textVersionForm.setValue("bodyMarkdown", current + tag);
                        }}
                        data-testid={`merge-tag-${tag}`}
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
              <FormField
                control={textVersionForm.control}
                name="bodyMarkdown"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Content</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        rows={12}
                        className="font-mono text-sm"
                        placeholder="Enter policy content with merge tags..."
                        data-testid="input-body-markdown"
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
                  onClick={() => setShowTextVersionDialog(false)}
                  data-testid="button-cancel-text-version"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createTextVersionMutation.isPending}
                  data-testid="button-submit-text-version"
                >
                  Create Version
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={showAssignDialog} onOpenChange={(open) => { setShowAssignDialog(open); if (!open) { setAssignStep("select"); setAssignMode("office"); setSelectedUserIds([]); setSelectedRoles([]); setAssignDueDate(""); } }}>
        <DialogContent data-testid="dialog-assign" className="max-w-md">
          <DialogHeader>
            <DialogTitle>{assignStep === "confirm" ? "Confirm Assignment" : "Assign Acknowledgment"}</DialogTitle>
            <DialogDescription>
              {assignStep === "confirm"
                ? "Review your selection before assigning."
                : "Assign staff to acknowledge the latest published version of this document."}
            </DialogDescription>
          </DialogHeader>

          {assignStep === "select" ? (
            <div className="space-y-4">
              <div className="flex gap-2 flex-wrap">
                <Button
                  variant={assignMode === "office" ? "default" : "outline"}
                  size="sm"
                  onClick={() => { setAssignMode("office"); setSelectedRoles([]); setSelectedUserIds([]); }}
                  data-testid="button-assign-entire-office"
                >
                  <Users className="h-4 w-4 mr-1" />
                  Entire Office
                </Button>
                <Button
                  variant={assignMode === "roles" ? "default" : "outline"}
                  size="sm"
                  onClick={() => { setAssignMode("roles"); setSelectedUserIds([]); }}
                  data-testid="button-assign-by-roles"
                >
                  By Role
                </Button>
                <Button
                  variant={assignMode === "users" ? "default" : "outline"}
                  size="sm"
                  onClick={() => { setAssignMode("users"); setSelectedRoles([]); }}
                  data-testid="button-assign-by-users"
                >
                  Individual
                </Button>
              </div>

              {assignMode === "office" && (
                <div className="rounded-md border p-3">
                  <p className="text-sm text-muted-foreground" data-testid="text-entire-office-info">
                    All active staff members ({staffList?.length || 0}) will be assigned to acknowledge this policy.
                  </p>
                </div>
              )}

              {assignMode === "roles" && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Select roles</p>
                  {ROLE_OPTIONS.map((roleOpt) => (
                    <label
                      key={roleOpt.value}
                      className="flex items-center gap-2 rounded-md px-3 py-2 cursor-pointer hover-elevate"
                      data-testid={`role-option-${roleOpt.value}`}
                    >
                      <Checkbox
                        checked={selectedRoles.includes(roleOpt.value)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedRoles([...selectedRoles, roleOpt.value]);
                          } else {
                            setSelectedRoles(selectedRoles.filter((r) => r !== roleOpt.value));
                          }
                        }}
                      />
                      <span className="text-sm">{roleOpt.label}</span>
                      <span className="text-xs text-muted-foreground ml-auto">
                        {staffList?.filter((s) => s.role === roleOpt.value).length || 0} staff
                      </span>
                    </label>
                  ))}
                </div>
              )}

              {assignMode === "users" && (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {staffList?.map((staff) => (
                    <label
                      key={staff.id}
                      className="flex items-center gap-2 rounded-md px-3 py-2 cursor-pointer hover-elevate"
                      data-testid={`staff-option-${staff.id}`}
                    >
                      <Checkbox
                        checked={selectedUserIds.includes(staff.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedUserIds([...selectedUserIds, staff.id]);
                          } else {
                            setSelectedUserIds(selectedUserIds.filter((uid) => uid !== staff.id));
                          }
                        }}
                      />
                      <span className="text-sm">{staff.name}</span>
                      <span className="text-xs text-muted-foreground ml-auto">{staff.role?.replace("_", " ")}</span>
                    </label>
                  ))}
                </div>
              )}

              <div>
                <label className="text-sm font-medium">Due Date (optional)</label>
                <Input
                  type="date"
                  value={assignDueDate}
                  onChange={(e) => setAssignDueDate(e.target.value)}
                  className="mt-1"
                  data-testid="input-assign-due-date"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-md border p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm font-medium">Target</span>
                  <span className="text-sm" data-testid="text-confirm-target">{getAssignmentSummary()}</span>
                </div>
                {assignDueDate && (
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm font-medium">Due Date</span>
                    <span className="text-sm" data-testid="text-confirm-due-date">{new Date(assignDueDate).toLocaleDateString()}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm font-medium">Document</span>
                  <span className="text-sm truncate max-w-[200px]" data-testid="text-confirm-doc">{doc?.title}</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Staff who have already been assigned will be skipped.
              </p>
            </div>
          )}

          <DialogFooter className="gap-2">
            {assignStep === "confirm" ? (
              <>
                <Button variant="outline" onClick={() => setAssignStep("select")} data-testid="button-back-assign">
                  Back
                </Button>
                <Button
                  onClick={() => assignMutation.mutate()}
                  disabled={assignMutation.isPending}
                  data-testid="button-submit-assign"
                >
                  <Send className="h-4 w-4 mr-2" />
                  Confirm & Assign
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setShowAssignDialog(false)} data-testid="button-cancel-assign">
                  Cancel
                </Button>
                <Button
                  onClick={() => setAssignStep("confirm")}
                  disabled={!canProceedToConfirm()}
                  data-testid="button-next-assign"
                >
                  Review
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
