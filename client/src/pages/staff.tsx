import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { inviteStaffSchema } from "@shared/schema";
import { z } from "zod";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Users, UserPlus, Loader2, UserX, UserCheck, Pencil, KeyRound, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { resetPasswordSchema } from "@shared/schema";
import { Link } from "wouter";
import type { User } from "@shared/schema";

type InviteForm = z.infer<typeof inviteStaffSchema>;
type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;

const editUserSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email required"),
  role: z.string().min(1),
  jobFunction: z.string().min(1),
  hireDate: z.string().optional(),
});

type EditUserForm = z.infer<typeof editUserSchema>;

export default function StaffPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [filter, setFilter] = useState<string>("all");

  const { data: staff, isLoading } = useQuery<User[]>({ queryKey: ["/api/staff"] });

  const addForm = useForm<InviteForm>({
    resolver: zodResolver(inviteStaffSchema),
    defaultValues: { name: "", email: "", role: "STAFF", jobFunction: "Assistant", password: "" },
  });

  const editForm = useForm<EditUserForm>({
    resolver: zodResolver(editUserSchema),
    defaultValues: { name: "", email: "", role: "STAFF", jobFunction: "Assistant", hireDate: "" },
  });

  useEffect(() => {
    if (editingUser) {
      editForm.reset({
        name: editingUser.name,
        email: editingUser.email,
        role: editingUser.role || "STAFF",
        jobFunction: editingUser.jobFunction || "Assistant",
        hireDate: editingUser.hireDate ? new Date(editingUser.hireDate).toISOString().split("T")[0] : "",
      });
    }
  }, [editingUser, editForm]);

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

  const editMutation = useMutation({
    mutationFn: async (data: EditUserForm) => {
      await apiRequest("PATCH", `/api/staff/${editingUser!.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff"] });
      setEditOpen(false);
      setEditingUser(null);
      toast({ title: "Staff member updated" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Update failed", description: err.message });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: async (userId: string) => {
      await apiRequest("PATCH", `/api/staff/${userId}/deactivate`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff"] });
      toast({ title: "Staff member deactivated" });
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: async (userId: string) => {
      await apiRequest("PATCH", `/api/staff/${userId}/reactivate`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/staff"] });
      toast({ title: "Staff member reactivated" });
    },
  });

  const resetForm = useForm<ResetPasswordForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "" },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async (data: ResetPasswordForm) => {
      await apiRequest("POST", `/api/staff/${resetUser!.id}/reset-password`, data);
    },
    onSuccess: () => {
      setResetOpen(false);
      setResetUser(null);
      resetForm.reset();
      toast({ title: "Password reset successfully" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Reset failed", description: err.message });
    },
  });

  const openReset = (member: User) => {
    setResetUser(member);
    setResetOpen(true);
    resetForm.reset({ newPassword: "" });
  };

  const filteredStaff = staff?.filter((s) => {
    if (filter === "all") return true;
    if (filter === "active") return s.isActive;
    if (filter === "inactive") return !s.isActive;
    return s.jobFunction === filter;
  });

  const openEdit = (member: User) => {
    setEditingUser(member);
    setEditOpen(true);
  };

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
                <FormField control={addForm.control} name="password" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Temporary Password</FormLabel>
                    <FormControl><Input type="password" {...field} data-testid="input-staff-password" /></FormControl>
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
                          <SelectItem value="Dentist">Dentist</SelectItem>
                          <SelectItem value="Hygienist">Hygienist</SelectItem>
                          <SelectItem value="Assistant">Assistant</SelectItem>
                          <SelectItem value="Front Desk">Front Desk</SelectItem>
                          <SelectItem value="Office Manager">Office Manager</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <Button type="submit" className="w-full" disabled={inviteMutation.isPending} data-testid="button-submit-staff">
                  {inviteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Add Staff Member
                </Button>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-wrap gap-2">
        {["all", "active", "inactive", "Dentist", "Hygienist", "Assistant", "Front Desk", "Office Manager"].map((f) => (
          <Button
            key={f}
            variant={filter === f ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(f)}
            data-testid={`button-filter-${f.toLowerCase().replace(/\s/g, "-")}`}
          >
            {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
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
                <TableHead className="text-right">Actions</TableHead>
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
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => openEdit(member)}
                        data-testid={`button-edit-${member.id}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => openReset(member)}
                        data-testid={`button-reset-password-${member.id}`}
                      >
                        <KeyRound className="h-4 w-4" />
                      </Button>
                      {member.isActive ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => deactivateMutation.mutate(member.id)}
                          data-testid={`button-deactivate-${member.id}`}
                        >
                          <UserX className="h-4 w-4" />
                        </Button>
                      ) : (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => reactivateMutation.mutate(member.id)}
                          data-testid={`button-reactivate-${member.id}`}
                        >
                          <UserCheck className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {(!filteredStaff || filteredStaff.length === 0) && (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                    <Users className="mx-auto mb-2 h-8 w-8 opacity-50" />
                    No staff members found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={(open) => { setEditOpen(open); if (!open) setEditingUser(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Staff Member</DialogTitle>
            <DialogDescription>Update information for {editingUser?.name}.</DialogDescription>
          </DialogHeader>
          {editingUser && (
            <>
              <div className="flex items-center gap-3 pb-2">
                <Avatar className="h-10 w-10">
                  <AvatarFallback className="bg-primary/10 text-primary">
                    {editingUser.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium">{editingUser.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {editingUser.isActive ? "Active" : "Inactive"} &middot; Joined {editingUser.hireDate ? new Date(editingUser.hireDate).toLocaleDateString() : "N/A"}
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
                            <SelectItem value="Dentist">Dentist</SelectItem>
                            <SelectItem value="Hygienist">Hygienist</SelectItem>
                            <SelectItem value="Assistant">Assistant</SelectItem>
                            <SelectItem value="Front Desk">Front Desk</SelectItem>
                            <SelectItem value="Office Manager">Office Manager</SelectItem>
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
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={resetOpen} onOpenChange={(open) => { setResetOpen(open); if (!open) setResetUser(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>Set a new temporary password for {resetUser?.name}.</DialogDescription>
          </DialogHeader>
          {resetUser && (
            <>
              <div className="flex items-center gap-3 pb-2">
                <Avatar className="h-10 w-10">
                  <AvatarFallback className="bg-primary/10 text-primary">
                    {resetUser.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium">{resetUser.name}</p>
                  <p className="text-xs text-muted-foreground">{resetUser.email}</p>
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
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
