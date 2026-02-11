import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import logoImg from "@assets/Transparent_Logo_1770822581443.png";

const acceptInviteFormSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters"),
  confirmPassword: z.string().min(6, "Password must be at least 6 characters"),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type AcceptInviteForm = z.infer<typeof acceptInviteFormSchema>;

export default function AcceptInvitePage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [orgName, setOrgName] = useState<string | null>(null);

  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");

  const form = useForm<AcceptInviteForm>({
    resolver: zodResolver(acceptInviteFormSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (data: AcceptInviteForm) => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiRequest("POST", "/api/auth/accept-invite", { token, password: data.password });
      const userData = await res.json();
      if (userData.orgName) {
        setOrgName(userData.orgName);
      }
      queryClient.setQueryData(["/api/auth/me"], userData);
      toast({ title: "Welcome!", description: userData.orgName ? `You've joined ${userData.orgName}` : "Your account is ready" });
      setLocation("/app");
    } catch (err: any) {
      toast({ variant: "destructive", title: "Failed to accept invite", description: err.message || "Could not accept invite" });
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <img src={logoImg} alt="Protocol4" className="mx-auto mb-4 h-14 w-14 object-contain" />
            <h1 className="text-2xl font-bold" data-testid="text-error-title">Invalid Link</h1>
            <p className="text-sm text-muted-foreground" data-testid="text-error-message">Invalid or missing invite link</p>
          </div>
          <div className="text-center">
            <Link href="/login">
              <Button variant="outline" data-testid="link-back-login">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Login
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/login">
            <Button variant="ghost" size="sm" className="mb-4" data-testid="link-back-login">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Login
            </Button>
          </Link>
          <img src={logoImg} alt="Protocol4" className="mx-auto mb-4 h-14 w-14 object-contain" />
          <h1 className="text-2xl font-bold" data-testid="text-accept-invite-title">Accept Invitation</h1>
          <p className="text-sm text-muted-foreground">Set your password to join your team</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <Input type="password" placeholder="Enter password" {...field} data-testid="input-password" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Confirm Password</FormLabel>
                      <FormControl>
                        <Input type="password" placeholder="Confirm password" {...field} data-testid="input-confirm-password" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={loading} data-testid="button-submit-accept-invite">
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Set Password & Join
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
