import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Building2, Loader2, Save, Upload, Trash2, Image, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { Organization, User } from "@shared/schema";

interface OrgData {
  org: Organization;
  staff: User[];
}

export default function OrgProfilePage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<OrgData>({ queryKey: ["/api/org"] });

  const form = useForm({
    defaultValues: {
      name: "",
      address: "",
      calendarYearStartMonth: "1",
      complianceOfficerUserId: "",
    },
    values: data ? {
      name: data.org.name || "",
      address: data.org.address || "",
      calendarYearStartMonth: String(data.org.calendarYearStartMonth || 1),
      complianceOfficerUserId: data.org.complianceOfficerUserId || "",
    } : undefined,
  });

  const mutation = useMutation({
    mutationFn: async (values: any) => {
      await apiRequest("PATCH", "/api/org", {
        ...values,
        calendarYearStartMonth: parseInt(values.calendarYearStartMonth),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/org"] });
      toast({ title: "Organization updated" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed to update", description: err.message });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-org-title">Organization Profile</h1>
        <p className="text-muted-foreground">Manage your dental practice details</p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2 pb-4">
          <Building2 className="h-5 w-5 text-primary" />
          <h2 className="font-semibold">Practice Information</h2>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-4 max-w-lg">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Practice Name</FormLabel>
                    <FormControl>
                      <Input {...field} data-testid="input-org-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Address</FormLabel>
                    <FormControl>
                      <Input {...field} data-testid="input-org-address" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="calendarYearStartMonth"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Calendar Year Start</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-calendar-month">
                          <SelectValue placeholder="Select month" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {months.map((m, i) => (
                          <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="complianceOfficerUserId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Compliance Officer</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-compliance-officer">
                          <SelectValue placeholder="Select staff member" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">Not assigned</SelectItem>
                        {data?.staff.filter((s) => s.isActive).map((s) => (
                          <SelectItem key={s.id} value={s.id}>{s.name} ({s.role})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" disabled={mutation.isPending} data-testid="button-save-org">
                {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Save Changes
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>

      <BrandingSection />
      <OrgSecuritySection />
    </div>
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
      toast({ title: "Updated successfully" });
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
          <p className="text-sm text-muted-foreground">Logo and contact info used in compliance documents via merge tags</p>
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
            <p className="text-xs text-muted-foreground">Populates the {"{{practice_phone}}"} merge tag in documents</p>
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
            <p className="text-xs text-muted-foreground">Populates the {"{{practice_email}}"} merge tag in documents</p>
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
        <Shield className="h-5 w-5 text-muted-foreground" />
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
