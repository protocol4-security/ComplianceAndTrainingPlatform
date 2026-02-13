import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { inviteStaffSchema } from "@shared/schema";
import { z } from "zod";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, UserPlus, Loader2, ChevronRight, Upload, Download, Briefcase, Plus, X, AlertCircle, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Link } from "wouter";
import type { User } from "@shared/schema";

type InviteForm = z.infer<typeof inviteStaffSchema>;

interface JobFunctionItem {
  id: string;
  name: string;
  isBuiltIn: boolean;
}

interface BulkUploadRow {
  name: string;
  email: string;
  jobFunction?: string;
  hireDate?: string;
}

interface BulkUploadResult {
  created: string[];
  skipped: string[];
  errors: string[];
}

export default function StaffPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [jobFnOpen, setJobFnOpen] = useState(false);
  const [newJobFn, setNewJobFn] = useState("");
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvRows, setCsvRows] = useState<BulkUploadRow[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [uploadResult, setUploadResult] = useState<BulkUploadResult | null>(null);
  const [bulkProvMode, setBulkProvMode] = useState<"INVITE_LINK" | "TEMP_PASSWORD">("INVITE_LINK");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: staff, isLoading } = useQuery<User[]>({ queryKey: ["/api/staff"] });
  const { data: jobFunctions } = useQuery<JobFunctionItem[]>({ queryKey: ["/api/job-functions"] });

  const jobFnNames = jobFunctions?.map(j => j.name) || ["Dentist", "Hygienist", "Assistant", "Front Desk", "Office Manager"];

  const addForm = useForm<InviteForm>({
    resolver: zodResolver(inviteStaffSchema),
    defaultValues: { name: "", email: "", role: "STAFF", jobFunction: "Assistant", provisioningMode: "INVITE_LINK", hireDate: "" },
  });

  const inviteMutation = useMutation({
    mutationFn: async (data: InviteForm) => {
      await apiRequest("POST", "/api/staff", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff"] });
      setAddOpen(false);
      addForm.reset();
      toast({ title: "Staff member added" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const createJobFnMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await apiRequest("POST", "/api/job-functions", { name });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/job-functions"] });
      setNewJobFn("");
      toast({ title: "Job function created" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const deleteJobFnMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/job-functions/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/job-functions"] });
      toast({ title: "Job function deleted" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const bulkUploadMutation = useMutation({
    mutationFn: async (rows: BulkUploadRow[]) => {
      const res = await apiRequest("POST", "/api/staff/bulk-upload", { rows, provisioningMode: bulkProvMode });
      return res.json() as Promise<BulkUploadResult>;
    },
    onSuccess: (result) => {
      setUploadResult(result);
      queryClient.invalidateQueries({ queryKey: ["/api/staff"] });
      queryClient.invalidateQueries({ queryKey: ["/api/job-functions"] });
      if (result.created.length > 0) {
        toast({ title: `${result.created.length} staff member${result.created.length !== 1 ? "s" : ""} added` });
      }
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Upload failed", description: err.message });
    },
  });

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) {
        setCsvErrors(["CSV must have a header row and at least one data row"]);
        return;
      }

      const header = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/['"]/g, ""));
      const nameIdx = header.findIndex(h => h === "name" || h === "full name" || h === "fullname");
      const emailIdx = header.findIndex(h => h === "email" || h === "email address");
      const jobIdx = header.findIndex(h => h === "job function" || h === "jobfunction" || h === "job" || h === "title" || h === "position");
      const hireDateIdx = header.findIndex(h => h === "hire date" || h === "hiredate" || h === "start date" || h === "startdate" || h === "date hired");
      if (nameIdx === -1 || emailIdx === -1) {
        setCsvErrors(["CSV must have 'name' and 'email' columns"]);
        return;
      }

      const errors: string[] = [];
      const rows: BulkUploadRow[] = [];

      for (let i = 1; i < lines.length; i++) {
        const values = parseCsvLine(lines[i]);
        const name = values[nameIdx]?.trim();
        const email = values[emailIdx]?.trim();
        const jobFunction = jobIdx >= 0 ? values[jobIdx]?.trim() : undefined;
        const hireDateRaw = hireDateIdx >= 0 ? values[hireDateIdx]?.trim() : undefined;

        if (!name || !email) {
          errors.push(`Row ${i + 1}: Missing name or email`);
          continue;
        }
        if (!email.includes("@")) {
          errors.push(`Row ${i + 1}: Invalid email "${email}"`);
          continue;
        }

        let hireDate: string | undefined;
        if (hireDateRaw) {
          const parsed = new Date(hireDateRaw);
          if (!isNaN(parsed.getTime())) {
            hireDate = parsed.toISOString().split("T")[0];
          } else {
            errors.push(`Row ${i + 1}: Invalid hire date "${hireDateRaw}"`);
            continue;
          }
        }

        rows.push({ name, email, jobFunction: jobFunction || undefined, hireDate });
      }

      setCsvRows(rows);
      setCsvErrors(errors);
      setUploadResult(null);
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const parseCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const uniqueJobFunctions = Array.from(new Set(staff?.map(s => s.jobFunction).filter(Boolean) as string[]));
  const filterOptions = ["all", "active", "inactive", ...jobFnNames];

  const filteredStaff = staff?.filter((s) => {
    if (filter === "all") return true;
    if (filter === "active") return s.isActive;
    if (filter === "inactive") return !s.isActive;
    return s.jobFunction === filter;
  });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-staff-title">Staff Management</h1>
          <p className="text-muted-foreground">{staff?.length || 0} team members</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Dialog open={jobFnOpen} onOpenChange={setJobFnOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="button-manage-job-functions">
                <Briefcase className="mr-2 h-4 w-4" />
                Job Functions
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Manage Job Functions</DialogTitle>
                <DialogDescription>Create custom job functions for your organization.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-sm font-medium">Built-in</p>
                  <div className="flex flex-wrap gap-2">
                    {jobFunctions?.filter(j => j.isBuiltIn).map(j => (
                      <Badge key={j.id} variant="secondary">{j.name}</Badge>
                    ))}
                  </div>
                </div>
                {jobFunctions?.filter(j => !j.isBuiltIn).length ? (
                  <div>
                    <p className="mb-2 text-sm font-medium">Custom</p>
                    <div className="space-y-2">
                      {jobFunctions?.filter(j => !j.isBuiltIn).map(j => (
                        <div key={j.id} className="flex items-center justify-between gap-2 rounded-md border p-2" data-testid={`job-function-${j.id}`}>
                          <span className="text-sm">{j.name}</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteJobFnMutation.mutate(j.id)}
                            disabled={deleteJobFnMutation.isPending}
                            data-testid={`button-delete-job-fn-${j.id}`}
                          >
                            <X className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <Input
                    value={newJobFn}
                    onChange={(e) => setNewJobFn(e.target.value)}
                    placeholder="New job function..."
                    data-testid="input-new-job-function"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newJobFn.trim()) {
                        e.preventDefault();
                        createJobFnMutation.mutate(newJobFn.trim());
                      }
                    }}
                  />
                  <Button
                    onClick={() => newJobFn.trim() && createJobFnMutation.mutate(newJobFn.trim())}
                    disabled={!newJobFn.trim() || createJobFnMutation.isPending}
                    data-testid="button-add-job-function"
                  >
                    {createJobFnMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={csvOpen} onOpenChange={(open) => {
            setCsvOpen(open);
            if (!open) { setCsvRows([]); setCsvErrors([]); setUploadResult(null); }
          }}>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="button-bulk-upload">
                <Upload className="mr-2 h-4 w-4" />
                Bulk Upload
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Bulk Upload Staff</DialogTitle>
                <DialogDescription>Upload a CSV file to add multiple staff members at once. All users will be added with the Staff role.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="rounded-md border border-dashed p-4 text-center">
                  <Upload className="mx-auto mb-2 h-8 w-8 text-muted-foreground opacity-50" />
                  <p className="mb-2 text-sm text-muted-foreground">
                    CSV file with columns: <span className="font-medium">name</span>, <span className="font-medium">email</span>, <span className="font-medium">job function</span> (optional), <span className="font-medium">hire date</span> (optional)
                  </p>
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv"
                      className="hidden"
                      onChange={handleCsvFile}
                      data-testid="input-csv-file"
                    />
                    <Button variant="outline" onClick={() => fileInputRef.current?.click()} data-testid="button-choose-csv">
                      Choose CSV File
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        const template = "name,email,job function,hire date\nJane Doe,jane@example.com,Hygienist,2025-01-15\nJohn Smith,john@example.com,Assistant,";
                        const blob = new Blob([template], { type: "text/csv" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = "staff_upload_template.csv";
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      data-testid="button-download-template"
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Download Template
                    </Button>
                  </div>
                </div>

                {csvErrors.length > 0 && (
                  <div className="rounded-md border border-destructive/50 bg-destructive/5 p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <AlertCircle className="h-4 w-4 text-destructive" />
                      <span className="text-sm font-medium text-destructive">Parse Warnings</span>
                    </div>
                    {csvErrors.map((err, i) => (
                      <p key={i} className="text-xs text-destructive">{err}</p>
                    ))}
                  </div>
                )}

                {csvRows.length > 0 && !uploadResult && (
                  <>
                    <div className="rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Job Function</TableHead>
                            <TableHead>Hire Date</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {csvRows.slice(0, 20).map((row, i) => (
                            <TableRow key={i} data-testid={`row-csv-preview-${i}`}>
                              <TableCell className="text-sm">{row.name}</TableCell>
                              <TableCell className="text-sm">{row.email}</TableCell>
                              <TableCell className="text-sm">{row.jobFunction || "-"}</TableCell>
                              <TableCell className="text-sm">{row.hireDate || "-"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      {csvRows.length > 20 && (
                        <p className="p-2 text-center text-xs text-muted-foreground">...and {csvRows.length - 20} more</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Provisioning Mode</label>
                      <Select value={bulkProvMode} onValueChange={(v: "INVITE_LINK" | "TEMP_PASSWORD") => setBulkProvMode(v)}>
                        <SelectTrigger data-testid="select-bulk-provisioning-mode"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="INVITE_LINK">Send invite email</SelectItem>
                          <SelectItem value="TEMP_PASSWORD">Set temporary password</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      className="w-full"
                      onClick={() => bulkUploadMutation.mutate(csvRows)}
                      disabled={bulkUploadMutation.isPending}
                      data-testid="button-confirm-upload"
                    >
                      {bulkUploadMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Upload {csvRows.length} Staff Member{csvRows.length !== 1 ? "s" : ""}
                    </Button>
                  </>
                )}

                {uploadResult && (
                  <div className="space-y-3">
                    {uploadResult.created.length > 0 && (
                      <div className="rounded-md border border-green-500/30 bg-green-500/5 p-3">
                        <div className="flex items-center gap-2 mb-1">
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                          <span className="text-sm font-medium">Created ({uploadResult.created.length})</span>
                        </div>
                        <p className="text-xs text-muted-foreground">{uploadResult.created.join(", ")}</p>
                      </div>
                    )}
                    {uploadResult.skipped.length > 0 && (
                      <div className="rounded-md border border-yellow-500/30 bg-yellow-500/5 p-3">
                        <div className="flex items-center gap-2 mb-1">
                          <AlertCircle className="h-4 w-4 text-yellow-600" />
                          <span className="text-sm font-medium">Skipped ({uploadResult.skipped.length})</span>
                        </div>
                        <p className="text-xs text-muted-foreground">{uploadResult.skipped.join(", ")}</p>
                      </div>
                    )}
                    {uploadResult.errors.length > 0 && (
                      <div className="rounded-md border border-destructive/50 bg-destructive/5 p-3">
                        <div className="flex items-center gap-2 mb-1">
                          <AlertCircle className="h-4 w-4 text-destructive" />
                          <span className="text-sm font-medium">Errors ({uploadResult.errors.length})</span>
                        </div>
                        {uploadResult.errors.map((err, i) => (
                          <p key={i} className="text-xs text-destructive">{err}</p>
                        ))}
                      </div>
                    )}
                    <Button variant="outline" className="w-full" onClick={() => { setCsvRows([]); setCsvErrors([]); setUploadResult(null); }} data-testid="button-upload-again">
                      Upload Another File
                    </Button>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-staff">
                <UserPlus className="mr-2 h-4 w-4" />
                Add Staff
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Staff Member</DialogTitle>
                <DialogDescription>Add a new team member to your organization.</DialogDescription>
              </DialogHeader>
              <Form {...addForm}>
                <form onSubmit={addForm.handleSubmit((v) => inviteMutation.mutate(v))} className="space-y-4">
                  <FormField control={addForm.control} name="name" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full Name</FormLabel>
                      <FormControl><Input {...field} data-testid="input-staff-name" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={addForm.control} name="email" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl><Input {...field} data-testid="input-staff-email" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={addForm.control} name="provisioningMode" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Provisioning Mode</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger data-testid="select-provisioning-mode"><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="INVITE_LINK">Send invite email</SelectItem>
                          <SelectItem value="TEMP_PASSWORD">Set temporary password</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={addForm.control} name="role" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Role</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl><SelectTrigger data-testid="select-staff-role"><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="STAFF">Staff</SelectItem>
                            <SelectItem value="OFFICE_ADMIN">Office Admin</SelectItem>
                            <SelectItem value="COMPLIANCE_OFFICER">Compliance Officer</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={addForm.control} name="jobFunction" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Job Function</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl><SelectTrigger data-testid="select-staff-job"><SelectValue /></SelectTrigger></FormControl>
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
                  <FormField control={addForm.control} name="hireDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Hire Date (optional)</FormLabel>
                      <FormControl><Input type="date" {...field} data-testid="input-staff-hire-date" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <Button type="submit" className="w-full" disabled={inviteMutation.isPending} data-testid="button-submit-staff">
                    {inviteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Add Staff Member
                  </Button>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {filterOptions.map((f) => (
          <Button
            key={f}
            variant={filter === f ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(f)}
            data-testid={`button-filter-${f.toLowerCase().replace(/\s/g, "-")}`}
          >
            {f === "all" ? "All" : f === "active" ? "Active" : f === "inactive" ? "Inactive" : f}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Job Function</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Hire Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStaff?.map((member) => (
                <TableRow key={member.id} data-testid={`row-staff-${member.id}`}>
                  <TableCell>
                    <Link href={`/app/staff/${member.id}`} data-testid={`link-staff-detail-${member.id}`}>
                      <div className="flex items-center gap-3 cursor-pointer group">
                        <Avatar className="h-8 w-8">
                          <AvatarFallback className="text-xs bg-primary/10 text-primary">
                            {member.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium group-hover:underline">{member.name}</p>
                          <p className="text-xs text-muted-foreground">{member.email}</p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{member.role?.replace("_", " ")}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">{member.jobFunction || "-"}</TableCell>
                  <TableCell>
                    <Badge variant={member.isActive ? "default" : "destructive"}>
                      {member.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {member.hireDate ? new Date(member.hireDate).toLocaleDateString() : "-"}
                  </TableCell>
                </TableRow>
              ))}
              {(!filteredStaff || filteredStaff.length === 0) && (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                    <Users className="mx-auto mb-2 h-8 w-8 opacity-50" />
                    No staff members found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
