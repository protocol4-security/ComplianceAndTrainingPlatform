import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import {
  ArrowLeft,
  Shield,
  Upload,
  Trash2,
  FileText,
  CheckCircle,
  Clock,
  AlertTriangle,
  Download,
  Info,
  RefreshCw,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState, useRef } from "react";

interface EvidenceItem {
  id: string;
  taskInstanceId: string;
  checklistItemId: string | null;
  orgId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  uploadedByUserId: string;
  uploadedByName: string;
  createdAt: string;
}

interface ChecklistItem {
  id: string;
  taskInstanceId: string;
  templateItemId: string;
  label: string;
  requiresEvidence: boolean;
  evidenceGuidance: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  completedByName: string | null;
  sortOrder: number;
  evidence: EvidenceItem[];
}

interface TaskDetail {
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
  checklist: ChecklistItem[];
  generalEvidence: EvidenceItem[];
}

function statusBadge(status: string) {
  switch (status) {
    case "COMPLETED":
      return <Badge variant="default">Completed</Badge>;
    case "OVERDUE":
      return <Badge variant="destructive">Overdue</Badge>;
    case "IN_PROGRESS":
      return <Badge variant="secondary">In Progress</Badge>;
    default:
      return <Badge variant="outline">Not Started</Badge>;
  }
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case "COMPLETED":
      return <CheckCircle className="h-6 w-6 text-green-500" />;
    case "OVERDUE":
      return <AlertTriangle className="h-6 w-6 text-red-500" />;
    case "IN_PROGRESS":
      return <Clock className="h-6 w-6 text-blue-500" />;
    default:
      return <Shield className="h-6 w-6 text-muted-foreground" />;
  }
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const CSV_TEMPLATES: Record<string, { fileName: string; headers: string[]; exampleRows: string[][] }> = {
  "Upload BAA tracking spreadsheet": {
    fileName: "BAA_Tracking_Template.csv",
    headers: ["Vendor Name", "BAA Status", "BAA Expiration Date", "Type of PHI Accessed", "Date Last Reviewed", "Notes"],
    exampleRows: [
      ["Example IT Provider", "Current", "12/31/2026", "ePHI - Patient Records", "01/15/2026", "Annual review completed"],
      ["Example Billing Service", "Expired", "06/30/2025", "Billing & Claims Data", "03/01/2025", "Renewal in progress"],
      ["Example Cloud Storage", "Current", "09/15/2026", "Backup Data", "01/15/2026", ""],
    ],
  },
  "Upload updated chemical inventory list": {
    fileName: "Chemical_Inventory_Template.csv",
    headers: ["Product Name", "Manufacturer", "SDS Available (Yes/No)", "Location Stored", "Quantity on Hand", "Date Last Reviewed", "Notes"],
    exampleRows: [
      ["Glutaraldehyde Solution", "3M", "Yes", "Sterilization Room Cabinet A", "2 bottles", "01/15/2026", "Cold sterilant"],
      ["Isopropyl Alcohol 70%", "Fisher Scientific", "Yes", "Treatment Room B", "4 bottles", "01/15/2026", "Surface disinfectant"],
      ["Sodium Hypochlorite 5.25%", "Clorox", "Yes", "Utility Room", "1 gallon", "01/15/2026", "General disinfectant"],
    ],
  },
  "Verify fire extinguisher inspections are current": {
    fileName: "Fire_Extinguisher_Inspection_Log.csv",
    headers: ["Extinguisher Location", "Extinguisher Type", "Inspection Date", "Inspector Name", "Pass/Fail", "Next Inspection Due", "Notes"],
    exampleRows: [
      ["Front Reception Area", "ABC Dry Chemical", "01/15/2026", "John Smith", "Pass", "02/15/2026", "Monthly visual inspection"],
      ["Treatment Room 1", "ABC Dry Chemical", "01/15/2026", "John Smith", "Pass", "02/15/2026", "Gauge in green zone"],
      ["Kitchen/Break Room", "Class K", "01/15/2026", "Fire Safety Co.", "Pass", "01/15/2027", "Annual professional inspection"],
    ],
  },
};

function downloadCsvTemplate(label: string) {
  const template = CSV_TEMPLATES[label];
  if (!template) return;
  const rows = [template.headers, ...template.exampleRows];
  const csvContent = rows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = template.fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reuploadInputRef = useRef<HTMLInputElement>(null);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [reuploadingEvidenceId, setReuploadingEvidenceId] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>("");
  const [notesInitialized, setNotesInitialized] = useState(false);
  const [deletingEvidence, setDeletingEvidence] = useState<{ id: string; fileName: string } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const { data, isLoading } = useQuery<TaskDetail>({
    queryKey: ["/api/tasks", id],
    queryFn: async () => {
      const res = await fetch(`/api/tasks/${id}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch task");
      return res.json();
    },
  });

  if (data && !notesInitialized) {
    setNotes(data.notes || "");
    setNotesInitialized(true);
  }

  const toggleChecklistMutation = useMutation({
    mutationFn: async ({ itemId, isCompleted }: { itemId: string; isCompleted: boolean }) => {
      await apiRequest("PATCH", `/api/tasks/${id}/checklist/${itemId}`, { isCompleted });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", id] });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ status }: { status: string }) => {
      await apiRequest("PATCH", `/api/tasks/${id}/status`, { status, notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      toast({ title: "Status updated" });
    },
    onError: (err: any) => {
      toast({ title: "Cannot update status", description: err.message, variant: "destructive" });
    },
  });

  const uploadEvidenceMutation = useMutation({
    mutationFn: async ({ file, checklistItemId }: { file: File; checklistItemId?: string }) => {
      const formData = new FormData();
      formData.append("file", file);
      if (checklistItemId) formData.append("checklistItemId", checklistItemId);

      setUploadProgress(0);
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) {
            setUploadProgress(Math.round((e.loaded / e.total) * 100));
          }
        });
        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText));
          } else {
            try {
              const err = JSON.parse(xhr.responseText);
              reject(new Error(err.message));
            } catch {
              reject(new Error("Upload failed"));
            }
          }
        });
        xhr.addEventListener("error", () => reject(new Error("Upload failed")));
        xhr.open("POST", `/api/tasks/${id}/evidence`);
        xhr.withCredentials = true;
        xhr.send(formData);
      });
    },
    onSuccess: () => {
      setUploadProgress(null);
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", id] });
      toast({ title: "Evidence uploaded" });
      setUploadingItemId(null);
    },
    onError: (err: any) => {
      setUploadProgress(null);
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    },
  });

  const deleteEvidenceMutation = useMutation({
    mutationFn: async (evidenceId: string) => {
      await apiRequest("DELETE", `/api/tasks/${id}/evidence/${evidenceId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", id] });
      toast({ title: "Evidence removed" });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const { data: evidenceStatus } = useQuery<Record<string, boolean>>({
    queryKey: ["/api/tasks", id, "evidence-status"],
    queryFn: async () => {
      const res = await fetch(`/api/tasks/${id}/evidence-status`, { credentials: "include" });
      if (!res.ok) return {};
      return res.json();
    },
    enabled: !!data,
  });

  const reuploadEvidenceMutation = useMutation({
    mutationFn: async ({ file, evidenceId }: { file: File; evidenceId: string }) => {
      const formData = new FormData();
      formData.append("file", file);

      setUploadProgress(0);
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) {
            setUploadProgress(Math.round((e.loaded / e.total) * 100));
          }
        });
        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText));
          } else {
            try {
              const err = JSON.parse(xhr.responseText);
              reject(new Error(err.message));
            } catch {
              reject(new Error("Re-upload failed"));
            }
          }
        });
        xhr.addEventListener("error", () => reject(new Error("Re-upload failed")));
        xhr.open("PUT", `/api/tasks/${id}/evidence/${evidenceId}`);
        xhr.withCredentials = true;
        xhr.send(formData);
      });
    },
    onSuccess: () => {
      setUploadProgress(null);
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks", id, "evidence-status"] });
      toast({ title: "Evidence re-uploaded" });
      setReuploadingEvidenceId(null);
    },
    onError: (err: any) => {
      setUploadProgress(null);
      toast({ title: "Re-upload failed", description: err.message, variant: "destructive" });
    },
  });

  const handleReuploadSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && reuploadingEvidenceId) {
      reuploadEvidenceMutation.mutate({ file, evidenceId: reuploadingEvidenceId });
    }
    e.target.value = "";
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, checklistItemId?: string) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadEvidenceMutation.mutate({ file, checklistItemId });
    }
    e.target.value = "";
  };

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!data) return null;

  const totalChecklist = data.checklist.length;
  const completedChecklist = data.checklist.filter((c) => c.isCompleted).length;
  const completionPercent = totalChecklist > 0 ? Math.round((completedChecklist / totalChecklist) * 100) : 0;
  const allChecklistComplete = completedChecklist === totalChecklist;
  const evidenceRequiredSatisfied = data.checklist
    .filter((c) => c.requiresEvidence)
    .every((c) => c.isCompleted && c.evidence.length > 0);
  const canComplete = allChecklistComplete && evidenceRequiredSatisfied && data.status !== "COMPLETED";

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate("/app/tasks")}
          data-testid="button-back"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <StatusIcon status={data.status} />
            <h1 className="text-2xl font-bold" data-testid="text-task-detail-title">
              {data.title}
            </h1>
            {statusBadge(data.status)}
            <Badge variant="outline">{data.track}</Badge>
          </div>
          <p className="mt-1 text-muted-foreground">{data.description}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card data-testid="card-task-year">
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Year</p>
            <p className="text-lg font-semibold">{data.year}</p>
          </CardContent>
        </Card>
        <Card data-testid="card-task-due">
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Due Date</p>
            <p className="text-lg font-semibold">
              {data.dueDate ? new Date(data.dueDate).toLocaleDateString() : "No due date"}
            </p>
          </CardContent>
        </Card>
        <Card data-testid="card-task-progress">
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Progress</p>
            <div className="flex items-center gap-2 mt-1">
              <Progress value={completionPercent} className="h-2 flex-1" />
              <span className="text-sm font-semibold">{completionPercent}%</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {completedChecklist} of {totalChecklist} items
            </p>
          </CardContent>
        </Card>
      </div>

      <Card data-testid="card-checklist">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
          <div>
            <h3 className="font-semibold">Evidence Checklist</h3>
            <p className="text-sm text-muted-foreground">
              Complete all items to mark this task as done
            </p>
          </div>
          <CheckCircle className="h-5 w-5 text-muted-foreground" />
        </CardHeader>
        <CardContent className="pt-2">
          <ul className="space-y-4">
            {data.checklist.map((item) => (
              <li
                key={item.id}
                className="rounded-md border p-3 space-y-2"
                data-testid={`checklist-item-${item.id}`}
              >
                <div className="flex items-start gap-3">
                  <Checkbox
                    checked={item.isCompleted}
                    disabled={
                      data.status === "COMPLETED" ||
                      toggleChecklistMutation.isPending ||
                      (item.requiresEvidence && item.evidence.length === 0 && !item.isCompleted)
                    }
                    onCheckedChange={(checked) => {
                      toggleChecklistMutation.mutate({
                        itemId: item.id,
                        isCompleted: !!checked,
                      });
                    }}
                    data-testid={`checkbox-item-${item.id}`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-sm ${item.isCompleted ? "line-through text-muted-foreground" : ""}`}
                      >
                        {item.label}
                      </span>
                      {item.requiresEvidence && (
                        <span className="inline-flex items-center gap-1">
                          <Badge variant="outline" className="text-xs" data-testid={`badge-evidence-required-${item.id}`}>
                            Evidence Required
                          </Badge>
                          {item.evidenceGuidance && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button type="button" className="inline-flex" data-testid={`tooltip-evidence-guidance-${item.id}`}>
                                  <Info className="h-3.5 w-3.5 text-muted-foreground" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent side="bottom" className="max-w-xs text-xs" data-testid={`tooltip-content-evidence-${item.id}`}>
                                {item.evidenceGuidance}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </span>
                      )}
                    </div>
                    {item.completedByName && item.completedAt && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Completed by {item.completedByName} on{" "}
                        {new Date(item.completedAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {CSV_TEMPLATES[item.label] && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => downloadCsvTemplate(item.label)}
                        data-testid={`button-download-template-${item.id}`}
                      >
                        <Download className="h-3 w-3 mr-1" />
                        Template
                      </Button>
                    )}
                    {item.evidence.length === 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setUploadingItemId(item.id);
                          fileInputRef.current?.click();
                        }}
                        disabled={uploadEvidenceMutation.isPending}
                        data-testid={`button-upload-evidence-${item.id}`}
                      >
                        <Upload className="h-3 w-3 mr-1" />
                        Upload
                      </Button>
                    )}
                  </div>
                </div>

                {uploadEvidenceMutation.isPending && uploadingItemId === item.id && uploadProgress !== null && (
                  <div className="ml-7 flex items-center gap-3" data-testid={`upload-progress-${item.id}`}>
                    <Progress value={uploadProgress} className="h-2 flex-1" />
                    <span className="text-xs text-muted-foreground w-10 text-right shrink-0">{uploadProgress}%</span>
                  </div>
                )}

                {item.evidence.length > 0 && (
                  <div className="ml-7 space-y-1.5">
                    {item.evidence.map((ev) => {
                      const fileMissing = evidenceStatus && evidenceStatus[ev.id] === false;
                      return (
                        <div key={ev.id} className="space-y-1">
                          <div
                            className={`flex items-center justify-between gap-2 rounded-md px-3 py-1.5 text-sm ${fileMissing ? "bg-destructive/10 border border-destructive/30" : "bg-muted/50"}`}
                            data-testid={`evidence-${ev.id}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className={`h-3 w-3 shrink-0 ${fileMissing ? "text-destructive" : "text-muted-foreground"}`} />
                              <span className="truncate">{ev.fileName}</span>
                              <span className="text-xs text-muted-foreground shrink-0">
                                ({formatFileSize(ev.fileSize)})
                              </span>
                              {fileMissing && (
                                <Badge variant="destructive" className="text-xs shrink-0" data-testid={`badge-missing-${ev.id}`}>
                                  File Missing
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => {
                                      setReuploadingEvidenceId(ev.id);
                                      reuploadInputRef.current?.click();
                                    }}
                                    disabled={reuploadEvidenceMutation.isPending}
                                    data-testid={`button-reupload-${ev.id}`}
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom" className="text-xs">
                                  {fileMissing ? "Re-upload missing file" : "Replace file"}
                                </TooltipContent>
                              </Tooltip>
                              {!fileMissing && (
                                <a
                                  href={`/api/evidence/${ev.id}/download`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <Button size="icon" variant="ghost" data-testid={`button-download-${ev.id}`}>
                                    <Download className="h-3 w-3" />
                                  </Button>
                                </a>
                              )}
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => setDeletingEvidence({ id: ev.id, fileName: ev.fileName })}
                                disabled={deleteEvidenceMutation.isPending}
                                data-testid={`button-delete-evidence-${ev.id}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                          {reuploadEvidenceMutation.isPending && reuploadingEvidenceId === ev.id && uploadProgress !== null && (
                            <div className="flex items-center gap-3 px-3" data-testid={`reupload-progress-${ev.id}`}>
                              <Progress value={uploadProgress} className="h-2 flex-1" />
                              <span className="text-xs text-muted-foreground w-10 text-right shrink-0">{uploadProgress}%</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {data.generalEvidence.length > 0 && (
        <Card data-testid="card-general-evidence">
          <CardHeader className="pb-2">
            <h3 className="font-semibold">General Evidence</h3>
          </CardHeader>
          <CardContent className="pt-2 space-y-1.5">
            {data.generalEvidence.map((ev) => {
              const fileMissing = evidenceStatus && evidenceStatus[ev.id] === false;
              return (
                <div key={ev.id} className="space-y-1">
                  <div
                    className={`flex items-center justify-between gap-2 rounded-md px-3 py-1.5 text-sm ${fileMissing ? "bg-destructive/10 border border-destructive/30" : "bg-muted/50"}`}
                    data-testid={`general-evidence-${ev.id}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className={`h-3 w-3 shrink-0 ${fileMissing ? "text-destructive" : "text-muted-foreground"}`} />
                      <span className="truncate">{ev.fileName}</span>
                      <span className="text-xs text-muted-foreground">
                        ({formatFileSize(ev.fileSize)}) - {ev.uploadedByName}
                      </span>
                      {fileMissing && (
                        <Badge variant="destructive" className="text-xs shrink-0" data-testid={`badge-missing-${ev.id}`}>
                          File Missing
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setReuploadingEvidenceId(ev.id);
                              reuploadInputRef.current?.click();
                            }}
                            disabled={reuploadEvidenceMutation.isPending}
                            data-testid={`button-reupload-${ev.id}`}
                          >
                            <RefreshCw className="h-3 w-3" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" className="text-xs">
                          {fileMissing ? "Re-upload missing file" : "Replace file"}
                        </TooltipContent>
                      </Tooltip>
                      {!fileMissing && (
                        <a
                          href={`/api/evidence/${ev.id}/download`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Button size="icon" variant="ghost" data-testid={`button-download-general-${ev.id}`}>
                            <Download className="h-3 w-3" />
                          </Button>
                        </a>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setDeletingEvidence({ id: ev.id, fileName: ev.fileName })}
                        data-testid={`button-delete-general-${ev.id}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  {reuploadEvidenceMutation.isPending && reuploadingEvidenceId === ev.id && uploadProgress !== null && (
                    <div className="flex items-center gap-3 px-3" data-testid={`reupload-progress-general-${ev.id}`}>
                      <Progress value={uploadProgress} className="h-2 flex-1" />
                      <span className="text-xs text-muted-foreground w-10 text-right shrink-0">{uploadProgress}%</span>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card data-testid="card-notes">
        <CardHeader className="pb-2">
          <h3 className="font-semibold">Notes</h3>
        </CardHeader>
        <CardContent className="pt-2">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add notes about this compliance task..."
            className="resize-none"
            rows={3}
            disabled={data.status === "COMPLETED"}
            data-testid="textarea-notes"
          />
        </CardContent>
      </Card>

      {data.status !== "COMPLETED" && (
        <div className="flex items-center justify-end gap-3 flex-wrap">
          {data.status !== "IN_PROGRESS" && (
            <Button
              variant="outline"
              onClick={() => updateStatusMutation.mutate({ status: "IN_PROGRESS" })}
              disabled={updateStatusMutation.isPending}
              data-testid="button-mark-in-progress"
            >
              <Clock className="h-4 w-4 mr-2" />
              Mark In Progress
            </Button>
          )}
          <Button
            onClick={() => updateStatusMutation.mutate({ status: "COMPLETED" })}
            disabled={!canComplete || updateStatusMutation.isPending}
            data-testid="button-mark-complete"
          >
            <CheckCircle className="h-4 w-4 mr-2" />
            Mark Complete
          </Button>
        </div>
      )}

      {data.status === "COMPLETED" && data.completedByName && data.completedAt && (
        <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300">
          <CheckCircle className="h-4 w-4 shrink-0" />
          <span>
            Completed by {data.completedByName} on{" "}
            {new Date(data.completedAt).toLocaleDateString()}
          </span>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => handleFileSelect(e, uploadingItemId || undefined)}
        data-testid="input-file-upload"
      />
      <input
        ref={reuploadInputRef}
        type="file"
        className="hidden"
        onChange={handleReuploadSelect}
        data-testid="input-file-reupload"
      />

      <AlertDialog open={!!deletingEvidence} onOpenChange={(open) => { if (!open) setDeletingEvidence(null); }}>
        <AlertDialogContent data-testid="dialog-delete-evidence">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Evidence</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <span className="font-medium">{deletingEvidence?.fileName}</span>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingEvidence) {
                  deleteEvidenceMutation.mutate(deletingEvidence.id);
                  setDeletingEvidence(null);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
