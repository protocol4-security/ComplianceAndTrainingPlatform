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

const forceChangePasswordFormSchema = z.object({
  newPassword: z.string().min(6, "Password must be at least 6 characters"),
  confirmPassword: z.string().min(6, "Password must be at least 6 characters"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type ForceChangePasswordForm = z.infer<typeof forceChangePasswordFormSchema>;

export default function ForceChangePasswordPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  const params = new URLSearchParams(window.location.search);
  const userId = params.get("userId");

  const form = useForm<ForceChangePasswordForm>({
    resolver: zodResolver(forceChangePasswordFormSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const onSubmit = async (data: ForceChangePasswordForm) => {
    if (!userId) return;
    setLoading(true);
    try {
      const res = await apiRequest("POST", "/api/auth/force-change-password", { userId, newPassword: data.newPassword });
      const userData = await res.json();
      queryClient.setQueryData(["/api/auth/me"], userData);
      toast({ title: "Password updated", description: "Your new password has been set" });
      setLocation("/app");
    } catch (err: any) {
      toast({ variant: "destructive", title: "Failed to update password", description: err.message || "Could not change password" });
    } finally {
      setLoading(false);
    }
  };

  if (!userId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <img src={logoImg} alt="Protocol4" className="mx-auto mb-4 h-14 w-14 object-contain" />
            <h1 className="text-2xl font-bold" data-testid="text-error-title">Invalid Request</h1>
            <p className="text-sm text-muted-foreground" data-testid="text-error-message">Missing user information</p>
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
          <h1 className="text-2xl font-bold" data-testid="text-force-change-password-title">Change Password</h1>
          <p className="text-sm text-muted-foreground" data-testid="text-force-change-message">You must set a new password before continuing</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="newPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>New Password</FormLabel>
                      <FormControl>
                        <Input type="password" placeholder="Enter new password" {...field} data-testid="input-new-password" />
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
                        <Input type="password" placeholder="Confirm new password" {...field} data-testid="input-confirm-password" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={loading} data-testid="button-submit-force-change-password">
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Set New Password
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
