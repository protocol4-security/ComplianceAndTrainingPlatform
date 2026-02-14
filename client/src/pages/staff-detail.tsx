import { useMemo, useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { resetPasswordSchema } from "@shared/schema";
import { z } from "zod";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import {
  ArrowLeft, Mail, Briefcase, CalendarDays, Award,
  BookOpen, CheckCircle, Clock, Pencil, KeyRound,
  UserX, UserCheck, Loader2, AlertTriangle, Plus, FileText, Printer,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { User, Certificate, ModuleTemplate } from "@shared/schema";
import logoImg from "@assets/Transparent_Logo_1770822581443.png";

interface JobFunctionItem {
  id: string;
  name: string;
  isBuiltIn: boolean;
}

interface EnrichedCertificate extends Certificate {
  moduleName: string;
  moduleTrack: string;
  userName: string;
  orgName: string;
}

interface StaffAssignment {
  id: string;
  moduleId: string;
  moduleTitle: string;
  moduleTrack: string;
  status: string;
  dueDate: string | null;
}

interface StaffDetailData {
  user: User;
  certificates: EnrichedCertificate[];
  assignments: StaffAssignment[];
  assignmentCount: number;
  completedCount: number;
}

type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;

const editUserSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email required"),
  role: z.string().min(1),
  jobFunction: z.string().min(1),
  hireDate: z.string().optional(),
});

type EditUserForm = z.infer<typeof editUserSchema>;

export default function StaffDetailPage() {
  const { staffId } = useParams<{ staffId: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [assignModuleOpen, setAssignModuleOpen] = useState(false);
  const [selectedModuleId, setSelectedModuleId] = useState("");
  const [assignDueDate, setAssignDueDate] = useState("");
  const [deletingAssignmentId, setDeletingAssignmentId] = useState<string | null>(null);
  const [confirmUnassign, setConfirmUnassign] = useState<{ assignmentId: string; moduleTitle: string } | null>(null);
  const [printCert, setPrintCert] = useState<EnrichedCertificate | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string>("");

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        setLogoDataUrl(canvas.toDataURL("image/png"));
      }
    };
    img.src = logoImg;
  }, []);

  const handlePrintCert = () => {
    const printContent = printRef.current;
    if (!printContent) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Certificate - ${printCert?.certificateNumber}</title>
        <style>
          @page { size: landscape; margin: 0.5in; }
          body { font-family: 'Georgia', 'Times New Roman', serif; margin: 0; padding: 0; }
          .certificate { border: 3px solid #1a365d; padding: 48px; text-align: center; max-width: 900px; margin: 0 auto; position: relative; }
          .certificate::before { content: ''; position: absolute; top: 8px; left: 8px; right: 8px; bottom: 8px; border: 1px solid #2d5899; pointer-events: none; }
          .title { font-size: 32px; color: #1a365d; margin-bottom: 8px; font-weight: bold; letter-spacing: 2px; }
          .subtitle { font-size: 16px; color: #4a5568; margin-bottom: 32px; text-transform: uppercase; letter-spacing: 3px; }
          .presented { font-size: 14px; color: #718096; margin-bottom: 8px; }
          .name { font-size: 28px; font-weight: bold; color: #1a365d; margin-bottom: 24px; border-bottom: 2px solid #2d5899; display: inline-block; padding: 0 32px 4px; }
          .course-label { font-size: 14px; color: #718096; margin-bottom: 4px; }
          .course { font-size: 20px; color: #2d3748; margin-bottom: 8px; font-weight: 600; }
          .org { font-size: 16px; color: #2d3748; margin-bottom: 24px; }
          .footer { display: flex; justify-content: space-between; margin-top: 40px; padding: 0 40px; }
          .footer-item { text-align: center; }
          .footer-label { font-size: 11px; color: #a0aec0; text-transform: uppercase; letter-spacing: 1px; }
          .footer-value { font-size: 13px; color: #4a5568; margin-top: 4px; }
          .logo { display: flex; align-items: center; justify-content: center; gap: 10px; margin-bottom: 16px; }
          .logo img { height: 40px; width: 40px; object-fit: contain; }
          .logo span { font-size: 18px; color: #1a365d; font-weight: bold; }
        </style>
      </head>
      <body>
        ${printContent.innerHTML}
        <script>window.onload = function() { window.print(); window.close(); }<\/script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const { data, isLoading } = useQuery<StaffDetailData>({
    queryKey: ["/api/staff", staffId, "detail"],
    queryFn: async () => {
      const res = await fetch(`/api/staff/${staffId}/detail`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load staff member");
      return res.json();
    },
  });

  const { data: jobFunctions } = useQuery<JobFunctionItem[]>({ queryKey: ["/api/job-functions"] });
  const { data: allModules } = useQuery<ModuleTemplate[]>({ queryKey: ["/api/modules"] });

  const { data: docAssignments } = useQuery<any[]>({
    queryKey: ["/api/staff", staffId, "doc-assignments"],
    queryFn: async () => {
      const res = await fetch(`/api/doc-assignments/user/${staffId}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!staffId,
  });

  const assignModuleMutation = useMutation({
    mutationFn: async (formData: { moduleTemplateId: string; dueDate?: string }) => {
      await apiRequest("POST", "/api/assignments", {
        userIds: [staffId],
        moduleTemplateId: formData.moduleTemplateId,
        dueDate: formData.dueDate || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff", staffId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      setAssignModuleOpen(false);
      setSelectedModuleId("");
      setAssignDueDate("");
      toast({ title: "Module assigned successfully" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to assign", description: err.message });
    },
  });

  const unassignMutation = useMutation({
    mutationFn: async (assignmentId: string) => {
      setDeletingAssignmentId(assignmentId);
      await apiRequest("DELETE", `/api/assignments/${assignmentId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff", staffId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      toast({ title: "Training unassigned" });
      setDeletingAssignmentId(null);
      setConfirmUnassign(null);
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to unassign", description: err.message });
      setDeletingAssignmentId(null);
      setConfirmUnassign(null);
    },
  });
  const jobFnNames = jobFunctions?.map(j => j.name) || ["Dentist", "Hygienist", "Assistant", "Front Desk", "Office Manager"];

  const editForm = useForm<EditUserForm>({
    resolver: zodResolver(editUserSchema),
    defaultValues: { name: "", email: "", role: "STAFF", jobFunction: "Assistant", hireDate: "" },
  });

  const resetForm = useForm<ResetPasswordForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "" },
  });

  useEffect(() => {
    if (data?.user) {
      editForm.reset({
        name: data.user.name,
        email: data.user.email,
        role: data.user.role || "STAFF",
        jobFunction: data.user.jobFunction || "Assistant",
        hireDate: data.user.hireDate ? new Date(data.user.hireDate).toISOString().split("T")[0] : "",
      });
    }
  }, [data?.user, editForm]);

  const editMutation = useMutation({
    mutationFn: async (formData: EditUserForm) => {
      await apiRequest("PATCH", `/api/staff/${staffId}`, formData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff", staffId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/staff"] });
      setEditOpen(false);
      toast({ title: "Staff member updated" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Update failed", description: err.message });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async (formData: ResetPasswordForm) => {
      await apiRequest("POST", `/api/staff/${staffId}/reset-password`, formData);
    },
    onSuccess: () => {
      setResetOpen(false);
      resetForm.reset();
      toast({ title: "Password reset successfully" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Reset failed", description: err.message });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("PATCH", `/api/staff/${staffId}/deactivate`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff", staffId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/staff"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      toast({ title: "Staff member deactivated" });
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("PATCH", `/api/staff/${staffId}/reactivate`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff", staffId, "detail"] });
      queryClient.invalidateQueries({ queryKey: ["/api/staff"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/tracker"] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      toast({ title: "Staff member reactivated" });
    },
  });

  const certsByYear = useMemo(() => {
    if (!data?.certificates.length) return {};
    const grouped: Record<number, EnrichedCertificate[]> = {};
    for (const cert of data.certificates) {
      const year = new Date(cert.issuedAt).getFullYear();
      if (!grouped[year]) grouped[year] = [];
      grouped[year].push(cert);
    }
    return grouped;
  }, [data?.certificates]);

  const sortedYears = useMemo(() => {
    return Object.keys(certsByYear)
      .map(Number)
      .sort((a, b) => b - a);
  }, [certsByYear]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <p className="text-muted-foreground">Staff member not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate("/app/staff")}>
          Back to Staff
        </Button>
      </div>
    );
  }

  const { user, assignmentCount, completedCount } = data;

  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const roleName = (role: string) => {
    switch (role) {
      case "OWNER": return "Owner";
      case "OFFICE_ADMIN": return "Office Admin";
      case "COMPLIANCE_OFFICER": return "Compliance Officer";
      default: return "Staff";
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/app/staff")} data-testid="button-back-staff">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold" data-testid="text-staff-detail-title">Staff Member</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setEditOpen(true)} data-testid="button-edit-staff">
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <Button variant="outline" onClick={() => { resetForm.reset({ newPassword: "" }); setResetOpen(true); }} data-testid="button-reset-password">
            <KeyRound className="mr-2 h-4 w-4" />
            Reset Password
          </Button>
          {user.isActive ? (
            <Button
              variant="outline"
              onClick={() => deactivateMutation.mutate()}
              disabled={deactivateMutation.isPending}
              data-testid="button-deactivate-staff"
            >
              {deactivateMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserX className="mr-2 h-4 w-4" />}
              Deactivate
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => reactivateMutation.mutate()}
              disabled={reactivateMutation.isPending}
              data-testid="button-reactivate-staff"
            >
              {reactivateMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserCheck className="mr-2 h-4 w-4" />}
              Reactivate
            </Button>
          )}
        </div>
      </div>

      <Card data-testid="card-staff-info">
        <CardContent className="p-6">
          <div className="flex flex-wrap items-start gap-6">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="text-lg bg-primary/10 text-primary">{initials}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0 space-y-3">
              <div>
                <h2 className="text-xl font-semibold" data-testid="text-staff-name">{user.name}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" data-testid="badge-role">{roleName(user.role)}</Badge>
                  <Badge variant={user.isActive ? "default" : "destructive"} data-testid="badge-status">
                    {user.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-4 w-4 shrink-0" />
                  <span className="truncate" data-testid="text-staff-email">{user.email}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Briefcase className="h-4 w-4 shrink-0" />
                  <span data-testid="text-staff-job">{user.jobFunction || "Not set"}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <CalendarDays className="h-4 w-4 shrink-0" />
                  <span data-testid="text-staff-hire-date">
                    Hired {user.hireDate ? new Date(user.hireDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "N/A"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10">
              <BookOpen className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-assignment-count">{assignmentCount}</p>
              <p className="text-xs text-muted-foreground">Assigned Modules</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-green-100 dark:bg-green-950">
              <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-completed-count">{completedCount}</p>
              <p className="text-xs text-muted-foreground">Completed</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-amber-100 dark:bg-amber-950">
              <Award className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-certificate-count">{data.certificates.length}</p>
              <p className="text-xs text-muted-foreground">Certificates</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-blue-100 dark:bg-blue-950">
              <FileText className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-doc-ack-count">
                {docAssignments ? `${docAssignments.filter((a: any) => a.status === "ACKNOWLEDGED").length}/${docAssignments.length}` : "0/0"}
              </p>
              <p className="text-xs text-muted-foreground">Docs Acknowledged</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold" data-testid="text-assignments-heading">Training Assignments</h2>
          <Button variant="outline" onClick={() => { setSelectedModuleId(""); setAssignDueDate(""); setAssignModuleOpen(true); }} data-testid="button-assign-module">
            <Plus className="mr-2 h-4 w-4" />
            Assign Module
          </Button>
        </div>

        {(!data.assignments || data.assignments.length === 0) ? (
          <Card>
            <CardContent className="flex flex-col items-center py-12 text-center">
              <BookOpen className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">No training assigned yet.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {data.assignments.map((assignment) => {
              const isOverdue = assignment.status !== "COMPLETED" && assignment.dueDate && new Date(assignment.dueDate) < new Date();
              const displayStatus = isOverdue ? "OVERDUE" : assignment.status;
              return (
                <Card key={assignment.id} data-testid={`card-assignment-${assignment.id}`}>
                  <CardContent className="flex items-center justify-between gap-2 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm truncate" data-testid={`text-assignment-title-${assignment.id}`}>
                        {assignment.moduleTitle}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="text-xs" data-testid={`badge-assignment-track-${assignment.id}`}>
                          {assignment.moduleTrack}
                        </Badge>
                        {displayStatus === "COMPLETED" && (
                          <Badge variant="default" className="text-xs" data-testid={`badge-assignment-status-${assignment.id}`}>
                            <CheckCircle className="mr-1 h-3 w-3" />Completed
                          </Badge>
                        )}
                        {displayStatus === "IN_PROGRESS" && (
                          <Badge variant="secondary" className="text-xs" data-testid={`badge-assignment-status-${assignment.id}`}>
                            <Clock className="mr-1 h-3 w-3" />In Progress
                          </Badge>
                        )}
                        {displayStatus === "NOT_STARTED" && (
                          <Badge variant="outline" className="text-xs" data-testid={`badge-assignment-status-${assignment.id}`}>
                            Not Started
                          </Badge>
                        )}
                        {displayStatus === "OVERDUE" && (
                          <Badge variant="destructive" className="text-xs" data-testid={`badge-assignment-status-${assignment.id}`}>
                            <AlertTriangle className="mr-1 h-3 w-3" />Overdue
                          </Badge>
                        )}
                        {assignment.dueDate && assignment.status !== "COMPLETED" && (
                          <span className="text-xs text-muted-foreground">
                            Due {new Date(assignment.dueDate).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmUnassign({ assignmentId: assignment.id, moduleTitle: assignment.moduleTitle })}
                      disabled={unassignMutation.isPending && deletingAssignmentId === assignment.id}
                      data-testid={`button-unassign-${assignment.id}`}
                    >
                      {unassignMutation.isPending && deletingAssignmentId === assignment.id ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : null}
                      Unassign
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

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
                Are you sure you want to unassign <span className="font-semibold">{confirmUnassign?.moduleTitle}</span> from <span className="font-semibold">{data?.user?.name}</span>? Any progress on this training will be lost.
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

      <div className="space-y-4">
        <h2 className="text-lg font-semibold" data-testid="text-doc-acknowledgements-heading">Document Acknowledgements</h2>

        {(!docAssignments || docAssignments.length === 0) ? (
          <Card>
            <CardContent className="flex flex-col items-center py-12 text-center">
              <FileText className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground" data-testid="text-no-doc-assignments">No document assignments.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {docAssignments.map((da: any) => (
              <Card key={da.id} data-testid={`card-doc-assignment-${da.id}`}>
                <CardContent className="flex items-center justify-between gap-2 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <p className="font-medium text-sm truncate" data-testid={`text-doc-title-${da.id}`}>
                        {da.documentTitle || "Untitled Document"}
                      </p>
                      {da.versionNumber != null && (
                        <Badge variant="outline" className="text-xs shrink-0" data-testid={`badge-doc-version-${da.id}`}>
                          v{da.versionNumber}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {da.status === "ACKNOWLEDGED" ? (
                        <Badge variant="default" className="text-xs" data-testid={`badge-doc-status-${da.id}`}>
                          <CheckCircle className="mr-1 h-3 w-3" />Acknowledged
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs" data-testid={`badge-doc-status-${da.id}`}>
                          <Clock className="mr-1 h-3 w-3" />Pending
                        </Badge>
                      )}
                      {da.dueDate && (
                        <span className="text-xs text-muted-foreground" data-testid={`text-doc-due-${da.id}`}>
                          Due {new Date(da.dueDate).toLocaleDateString()}
                        </span>
                      )}
                      {da.status === "ACKNOWLEDGED" && da.acknowledgedAt && (
                        <span className="text-xs text-muted-foreground" data-testid={`text-doc-ack-date-${da.id}`}>
                          Acknowledged {new Date(da.acknowledgedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold" data-testid="text-certificates-heading">Certificates</h2>

        {sortedYears.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-12 text-center">
              <Award className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">No certificates earned yet.</p>
            </CardContent>
          </Card>
        ) : (
          sortedYears.map((year) => (
            <div key={year} className="space-y-3" data-testid={`section-year-${year}`}>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-muted-foreground" data-testid={`text-year-${year}`}>{year}</h3>
                <Badge variant="secondary" className="text-xs">{certsByYear[year].length}</Badge>
                <Separator className="flex-1" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {certsByYear[year].map((cert) => (
                  <Card key={cert.id} data-testid={`card-certificate-${cert.id}`}>
                    <CardContent className="flex items-start gap-3 p-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10">
                        <Award className="h-4 w-4 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm truncate" data-testid={`text-cert-module-${cert.id}`}>
                          {cert.moduleName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <Badge variant={cert.moduleTrack === "OSHA" ? "secondary" : "outline"} className="text-xs">
                            {cert.moduleTrack}
                          </Badge>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {new Date(cert.issuedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground truncate" data-testid={`text-cert-number-${cert.id}`}>
                            {cert.certificateNumber}
                          </p>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPrintCert(cert)}
                            data-testid={`button-print-cert-${cert.id}`}
                          >
                            <Printer className="mr-1.5 h-3 w-3" />
                            Print
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <Dialog open={!!printCert} onOpenChange={(open) => { if (!open) setPrintCert(null); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Certificate Preview</DialogTitle>
            <DialogDescription>Preview and print this certificate of completion.</DialogDescription>
          </DialogHeader>
          {printCert && (
            <>
              <div ref={printRef}>
                <div className="certificate" style={{ border: "3px solid #1a365d", padding: "48px", textAlign: "center", position: "relative" }}>
                  <div style={{ position: "absolute", top: 8, left: 8, right: 8, bottom: 8, border: "1px solid #2d5899", pointerEvents: "none" }} />
                  <div className="logo" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 16 }}>
                    <img src={logoDataUrl || logoImg} alt="Protocol4" style={{ height: 40, width: 40, objectFit: "contain" }} />
                    <span style={{ fontSize: 18, color: "#1a365d", fontWeight: "bold" }}>Protocol4 Compliance</span>
                  </div>
                  <div className="title" style={{ fontSize: 32, color: "#1a365d", marginBottom: 8, fontWeight: "bold", letterSpacing: 2 }}>
                    Certificate of Completion
                  </div>
                  <div className="subtitle" style={{ fontSize: 16, color: "#4a5568", marginBottom: 32, textTransform: "uppercase", letterSpacing: 3 }}>
                    {printCert.moduleTrack} Training
                  </div>
                  <div className="presented" style={{ fontSize: 14, color: "#718096", marginBottom: 8 }}>
                    This certifies that
                  </div>
                  <div className="name" style={{ fontSize: 28, fontWeight: "bold", color: "#1a365d", marginBottom: 24, borderBottom: "2px solid #2d5899", display: "inline-block", padding: "0 32px 4px" }}>
                    {printCert.userName}
                  </div>
                  <div className="course-label" style={{ fontSize: 14, color: "#718096", marginBottom: 4 }}>
                    has successfully completed the training course
                  </div>
                  <div className="course" style={{ fontSize: 20, color: "#2d3748", marginBottom: 8, fontWeight: 600 }}>
                    {printCert.moduleName}
                  </div>
                  <div className="org" style={{ fontSize: 16, color: "#2d3748", marginBottom: 24 }}>
                    {printCert.orgName}
                  </div>
                  <div className="footer" style={{ display: "flex", justifyContent: "space-between", marginTop: 40, padding: "0 40px" }}>
                    <div style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 11, color: "#a0aec0", textTransform: "uppercase", letterSpacing: 1 }}>Date Issued</div>
                      <div style={{ fontSize: 13, color: "#4a5568", marginTop: 4 }}>
                        {new Date(printCert.issuedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                      </div>
                    </div>
                    <div style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 11, color: "#a0aec0", textTransform: "uppercase", letterSpacing: 1 }}>Certificate Number</div>
                      <div style={{ fontSize: 13, color: "#4a5568", marginTop: 4 }}>{printCert.certificateNumber}</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setPrintCert(null)} data-testid="button-close-cert-print">
                  Close
                </Button>
                <Button onClick={handlePrintCert} data-testid="button-confirm-cert-print">
                  <Printer className="mr-2 h-4 w-4" />
                  Print Certificate
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Staff Member</DialogTitle>
            <DialogDescription>Update information for {user.name}.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-3 pb-2">
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-primary/10 text-primary">{initials}</AvatarFallback>
            </Avatar>
            <div>
              <p className="font-medium">{user.name}</p>
              <p className="text-xs text-muted-foreground">
                {user.isActive ? "Active" : "Inactive"} &middot; Joined {user.hireDate ? new Date(user.hireDate).toLocaleDateString() : "N/A"}
              </p>
            </div>
          </div>
          <Separator />
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit((v) => editMutation.mutate(v))} className="space-y-4 pt-2">
              <FormField control={editForm.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl><Input {...field} data-testid="input-edit-name" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={editForm.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl><Input {...field} data-testid="input-edit-email" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={editForm.control} name="role" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Role</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger data-testid="select-edit-role"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="STAFF">Staff</SelectItem>
                        <SelectItem value="OFFICE_ADMIN">Office Admin</SelectItem>
                        <SelectItem value="COMPLIANCE_OFFICER">Compliance Officer</SelectItem>
                        <SelectItem value="OWNER">Owner</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={editForm.control} name="jobFunction" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Job Function</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger data-testid="select-edit-job"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        {jobFnNames.map(j => (
                          <SelectItem key={j} value={j}>{j}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={editForm.control} name="hireDate" render={({ field }) => (
                <FormItem>
                  <FormLabel>Hire Date</FormLabel>
                  <FormControl><Input type="date" {...field} data-testid="input-edit-hire-date" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <Button type="submit" className="w-full" disabled={editMutation.isPending} data-testid="button-submit-edit">
                {editMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>Set a new temporary password for {user.name}.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-3 pb-2">
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-primary/10 text-primary">{initials}</AvatarFallback>
            </Avatar>
            <div>
              <p className="font-medium">{user.name}</p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <Separator />
          <Form {...resetForm}>
            <form onSubmit={resetForm.handleSubmit((v) => resetPasswordMutation.mutate(v))} className="space-y-4 pt-2">
              <FormField control={resetForm.control} name="newPassword" render={({ field }) => (
                <FormItem>
                  <FormLabel>New Password</FormLabel>
                  <FormControl><Input type="password" {...field} data-testid="input-reset-password" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <p className="text-xs text-muted-foreground">
                The staff member will need to use this new password to log in. Consider sharing it securely and asking them to change it afterward.
              </p>
              <Button type="submit" className="w-full" disabled={resetPasswordMutation.isPending} data-testid="button-submit-reset">
                {resetPasswordMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Reset Password
              </Button>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={assignModuleOpen} onOpenChange={(open) => { setAssignModuleOpen(open); if (!open) { setSelectedModuleId(""); setAssignDueDate(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Training Module</DialogTitle>
            <DialogDescription>Assign a training module to {user.name}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Training Module</label>
              <Select value={selectedModuleId} onValueChange={setSelectedModuleId}>
                <SelectTrigger data-testid="select-assign-staff-module"><SelectValue placeholder="Select a module" /></SelectTrigger>
                <SelectContent>
                  {allModules?.map((m) => (
                    <SelectItem key={m.id} value={m.id} data-testid={`option-module-${m.id}`}>
                      {m.moduleTrack || m.track}: {m.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Due Date (optional)</label>
              <Input type="date" value={assignDueDate} onChange={(e) => setAssignDueDate(e.target.value)} data-testid="input-assign-staff-due-date" />
            </div>
            <Button
              className="w-full"
              disabled={!selectedModuleId || assignModuleMutation.isPending}
              onClick={() => assignModuleMutation.mutate({ moduleTemplateId: selectedModuleId, dueDate: assignDueDate || undefined })}
              data-testid="button-submit-assign-module"
            >
              {assignModuleMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Assign Module
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
