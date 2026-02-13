import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordSchema, closeOrgSchema } from "@shared/schema";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { KeyRound, Loader2, AlertTriangle, XCircle, Shield, Building2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import type { Organization } from "@shared/schema";

type ChangePasswordForm = z.infer<typeof changePasswordSchema>;

type CloseOrgForm = z.infer<typeof closeOrgSchema>;

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });

  const changeMutation = useMutation({
    mutationFn: async (data: ChangePasswordForm) => {
      await apiRequest("POST", "/api/auth/change-password", data);
    },
    onSuccess: () => {
      form.reset();
      toast({ title: "Password changed successfully" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to change password", description: err.message });
    },
  });

  const initials = user?.name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?";

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-settings-title">Settings</h1>
        <p className="text-muted-foreground">Manage your account settings</p>
      </div>

      <Card data-testid="card-profile">
        <CardHeader className="flex flex-row items-center gap-4 pb-2">
          <Avatar className="h-12 w-12">
            <AvatarFallback className="bg-primary/10 text-primary text-lg">{initials}</AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">{user?.name}</h2>
            <p className="text-sm text-muted-foreground">{user?.email}</p>
          </div>
          <Badge variant="secondary">{user?.role?.replace("_", " ")}</Badge>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Job Function</span>
              <span>{user?.jobFunction || "Not set"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Hire Date</span>
              <span>{user?.hireDate ? new Date(user.hireDate).toLocaleDateString() : "Not set"}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card data-testid="card-change-password">
        <CardHeader className="flex flex-row items-center gap-2 pb-2">
          <KeyRound className="h-5 w-5 text-muted-foreground" />
          <div>
            <h3 className="font-semibold">Change Password</h3>
            <p className="text-sm text-muted-foreground">Update your account password</p>
          </div>
        </CardHeader>
        <CardContent>
          <Separator className="mb-4" />
          <Form {...form}>
            <form onSubmit={form.handleSubmit((v) => changeMutation.mutate(v))} className="space-y-4 max-w-sm">
              <FormField control={form.control} name="currentPassword" render={({ field }) => (
                <FormItem>
                  <FormLabel>Current Password</FormLabel>
                  <FormControl><Input type="password" {...field} data-testid="input-current-password" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="newPassword" render={({ field }) => (
                <FormItem>
                  <FormLabel>New Password</FormLabel>
                  <FormControl><Input type="password" {...field} data-testid="input-new-password" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <Button type="submit" disabled={changeMutation.isPending} data-testid="button-change-password">
                {changeMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Change Password
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>

      <TwoFactorSection />

      {(user?.role === "OWNER" || user?.role === "OFFICE_ADMIN") && <OrgSecuritySection />}

      {user?.role === "OWNER" && <CloseAccountSection orgName={user.orgName || ""} />}
    </div>
  );
}

function TwoFactorSection() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const toggle2FAMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("PATCH", "/api/auth/2fa", { enabled: !user?.twoFactorEnabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      toast({ title: user?.twoFactorEnabled ? "2FA disabled" : "2FA enabled" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  return (
    <Card data-testid="card-two-factor">
      <CardHeader className="flex flex-row items-center gap-2 pb-2">
        <Shield className="h-5 w-5 text-muted-foreground" />
        <div className="flex-1">
          <h3 className="font-semibold">Two-Factor Authentication</h3>
          <p className="text-sm text-muted-foreground">Add an extra layer of security to your account</p>
        </div>
        <Badge variant={user?.twoFactorEnabled ? "default" : "secondary"} data-testid="badge-2fa-status">
          {user?.twoFactorEnabled ? "Enabled" : "Disabled"}
        </Badge>
      </CardHeader>
      <CardContent>
        <Separator className="mb-4" />
        <Button
          variant={user?.twoFactorEnabled ? "destructive" : "default"}
          onClick={() => toggle2FAMutation.mutate()}
          disabled={toggle2FAMutation.isPending}
          data-testid="button-toggle-2fa"
        >
          {toggle2FAMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {user?.twoFactorEnabled ? "Disable 2FA" : "Enable 2FA"}
        </Button>
      </CardContent>
    </Card>
  );
}

function OrgSecuritySection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: orgData } = useQuery<{ org: Organization; staff: any[] }>({ queryKey: ["/api/org"] });

  const updateSecurityMutation = useMutation({
    mutationFn: async (payload: { require2FA?: boolean; inviteExpiryDays?: number }) => {
      await apiRequest("PATCH", "/api/org/security", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org"] });
      toast({ title: "Security settings updated" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  return (
    <Card data-testid="card-org-security">
      <CardHeader className="flex flex-row items-center gap-2 pb-2">
        <Building2 className="h-5 w-5 text-muted-foreground" />
        <div>
          <h3 className="font-semibold">Organization Security</h3>
          <p className="text-sm text-muted-foreground">Configure security policies for all staff</p>
        </div>
      </CardHeader>
      <CardContent>
        <Separator className="mb-4" />
        <div className="space-y-4 max-w-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Require 2FA for all users</p>
              <p className="text-xs text-muted-foreground">All staff must enable two-factor authentication</p>
            </div>
            <Switch
              checked={orgData?.org?.require2FA ?? false}
              onCheckedChange={(checked) => updateSecurityMutation.mutate({ require2FA: checked })}
              disabled={updateSecurityMutation.isPending}
              data-testid="switch-require-2fa"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Invite Link Expiry Days</label>
            <p className="text-xs text-muted-foreground">Number of days before invite links expire</p>
            <Input
              type="number"
              min={1}
              max={90}
              value={orgData?.org?.inviteExpiryDays ?? 7}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                if (val >= 1 && val <= 90) {
                  updateSecurityMutation.mutate({ inviteExpiryDays: val });
                }
              }}
              data-testid="input-invite-expiry-days"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}


function CloseAccountSection({ orgName }: { orgName: string }) {
  const { toast } = useToast();
  const [confirmName, setConfirmName] = useState("");
  const [password, setPassword] = useState("");

  const closeMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/org/close", { confirmName, password });
    },
    onSuccess: () => {
      toast({ title: "Organization closed. You will be logged out." });
      setTimeout(() => { window.location.href = "/"; }, 1500);
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to close organization", description: err.message });
    },
  });

  return (
    <Card className="border-destructive/30" data-testid="card-close-account">
      <CardHeader className="flex flex-row items-center gap-2 pb-2">
        <AlertTriangle className="h-5 w-5 text-destructive" />
        <div>
          <h3 className="font-semibold text-destructive">Close Organization</h3>
          <p className="text-sm text-muted-foreground">Permanently close your organization account</p>
        </div>
      </CardHeader>
      <CardContent>
        <Separator className="mb-4" />
        <div className="space-y-3 text-sm text-muted-foreground max-w-lg">
          <p>Closing your organization will:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Deactivate all user accounts in your organization</li>
            <li>Prevent any users from logging in</li>
            <li>Retain all compliance data for regulatory requirements</li>
          </ul>
          <p className="font-medium text-destructive">This action cannot be undone.</p>
        </div>
        <div className="mt-4">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" data-testid="button-close-org">
                <XCircle className="mr-2 h-4 w-4" />
                Close Organization
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Close {orgName}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently close your organization. All users will be deactivated.
                  Compliance data will be retained.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Type "{orgName}" to confirm</label>
                  <Input
                    value={confirmName}
                    onChange={e => setConfirmName(e.target.value)}
                    placeholder={orgName}
                    data-testid="input-close-confirm-name"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Enter your password</label>
                  <Input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Your password"
                    data-testid="input-close-password"
                  />
                </div>
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => closeMutation.mutate()}
                  disabled={confirmName !== orgName || !password || closeMutation.isPending}
                  data-testid="button-confirm-close-org"
                >
                  {closeMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Close Permanently
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}
