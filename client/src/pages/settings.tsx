import { useState, useRef } from "react";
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
import { KeyRound, Loader2, AlertTriangle, XCircle, Shield, Building2, Upload, Trash2, Image } from "lucide-react";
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

      {(user?.role === "OWNER" || user?.role === "OFFICE_ADMIN") && <BrandingSection />}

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

function BrandingSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { data: orgData } = useQuery<{ org: Organization; staff: any[] }>({ queryKey: ["/api/org"] });
  const org = orgData?.org;
  const hasLogo = !!org?.logoKey;

  const [phoneVal, setPhoneVal] = useState("");
  const [emailVal, setEmailVal] = useState("");
  const [phoneEditing, setPhoneEditing] = useState(false);
  const [emailEditing, setEmailEditing] = useState(false);

  const uploadLogoMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("logo", file);
      const res = await fetch("/api/org/logo", { method: "POST", body: formData, credentials: "include" });
      if (!res.ok) { const err = await res.json(); throw new Error(err.message || "Upload failed"); }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org"] });
      toast({ title: "Logo uploaded successfully" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to upload logo", description: err.message });
    },
  });

  const deleteLogoMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", "/api/org/logo");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org"] });
      toast({ title: "Logo removed" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to remove logo", description: err.message });
    },
  });

  const updateBrandingMutation = useMutation({
    mutationFn: async (payload: { phone?: string; email?: string }) => {
      await apiRequest("PATCH", "/api/org/security", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org"] });
      toast({ title: "Branding info updated" });
      setPhoneEditing(false);
      setEmailEditing(false);
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to update", description: err.message });
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ variant: "destructive", title: "Invalid file type", description: "Please select an image file (PNG, JPG, SVG)" });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ variant: "destructive", title: "File too large", description: "Logo must be under 5 MB" });
      return;
    }
    uploadLogoMutation.mutate(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <Card data-testid="card-branding">
      <CardHeader className="flex flex-row items-center gap-2 pb-2">
        <Image className="h-5 w-5 text-muted-foreground" />
        <div>
          <h3 className="font-semibold">Practice Branding</h3>
          <p className="text-sm text-muted-foreground">Upload your logo and set contact info for compliance documents</p>
        </div>
      </CardHeader>
      <CardContent>
        <Separator className="mb-4" />
        <div className="space-y-6 max-w-lg">
          <div className="space-y-3">
            <label className="text-sm font-medium">Practice Logo</label>
            <p className="text-xs text-muted-foreground">Used on compliance documents and audit reports. Recommended: PNG or SVG, max 5 MB.</p>
            <div className="flex items-center gap-4 flex-wrap">
              {hasLogo ? (
                <div className="flex items-center gap-3">
                  <img
                    src={`/api/org/logo?t=${Date.now()}`}
                    alt="Practice logo"
                    className="h-16 w-auto max-w-[200px] object-contain border rounded-md p-1"
                    data-testid="img-org-logo"
                  />
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => deleteLogoMutation.mutate()}
                    disabled={deleteLogoMutation.isPending}
                    data-testid="button-remove-logo"
                  >
                    {deleteLogoMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                    Remove
                  </Button>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground">No logo uploaded</div>
              )}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelect}
                  className="hidden"
                  data-testid="input-logo-file"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadLogoMutation.isPending}
                  data-testid="button-upload-logo"
                >
                  {uploadLogoMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  {hasLogo ? "Replace Logo" : "Upload Logo"}
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Practice Phone</label>
            <p className="text-xs text-muted-foreground">Used for the {"{{practice_phone}}"} merge tag in documents</p>
            <div className="flex items-center gap-2">
              {phoneEditing ? (
                <>
                  <Input
                    value={phoneVal}
                    onChange={(e) => setPhoneVal(e.target.value)}
                    placeholder="(555) 123-4567"
                    className="max-w-xs"
                    data-testid="input-practice-phone"
                  />
                  <Button size="sm" onClick={() => updateBrandingMutation.mutate({ phone: phoneVal })} disabled={updateBrandingMutation.isPending} data-testid="button-save-phone">
                    {updateBrandingMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPhoneEditing(false)} data-testid="button-cancel-phone">Cancel</Button>
                </>
              ) : (
                <>
                  <span className="text-sm">{org?.phone || "Not set"}</span>
                  <Button size="sm" variant="ghost" onClick={() => { setPhoneVal(org?.phone || ""); setPhoneEditing(true); }} data-testid="button-edit-phone">Edit</Button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Practice Email</label>
            <p className="text-xs text-muted-foreground">Used for the {"{{practice_email}}"} merge tag in documents</p>
            <div className="flex items-center gap-2">
              {emailEditing ? (
                <>
                  <Input
                    type="email"
                    value={emailVal}
                    onChange={(e) => setEmailVal(e.target.value)}
                    placeholder="office@example.com"
                    className="max-w-xs"
                    data-testid="input-practice-email"
                  />
                  <Button size="sm" onClick={() => updateBrandingMutation.mutate({ email: emailVal })} disabled={updateBrandingMutation.isPending} data-testid="button-save-email">
                    {updateBrandingMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEmailEditing(false)} data-testid="button-cancel-email">Cancel</Button>
                </>
              ) : (
                <>
                  <span className="text-sm">{org?.email || "Not set"}</span>
                  <Button size="sm" variant="ghost" onClick={() => { setEmailVal(org?.email || ""); setEmailEditing(true); }} data-testid="button-edit-email">Edit</Button>
                </>
              )}
            </div>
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
