import { useState, useEffect, useCallback } from "react";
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

const verify2faFormSchema = z.object({
  code: z.string().min(4, "Code required").max(6, "Code must be 6 digits"),
});

type Verify2faForm = z.infer<typeof verify2faFormSchema>;

export default function Verify2faPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(60);

  const params = new URLSearchParams(window.location.search);
  const pendingLoginId = params.get("pendingLoginId");

  const form = useForm<Verify2faForm>({
    resolver: zodResolver(verify2faFormSchema),
    defaultValues: { code: "" },
  });

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const onSubmit = async (data: Verify2faForm) => {
    if (!pendingLoginId) return;
    setLoading(true);
    try {
      const res = await apiRequest("POST", "/api/auth/verify-otp", { pendingLoginId, code: data.code });
      const userData = await res.json();
      queryClient.setQueryData(["/api/auth/me"], userData);
      setLocation(userData.platformRole ? "/admin" : "/app");
    } catch (err: any) {
      toast({ variant: "destructive", title: "Verification failed", description: err.message || "Invalid code" });
    } finally {
      setLoading(false);
    }
  };

  const handleResend = useCallback(async () => {
    if (!pendingLoginId || countdown > 0) return;
    setResending(true);
    try {
      await apiRequest("POST", "/api/auth/resend-otp", { pendingLoginId });
      toast({ title: "Code sent", description: "A new verification code has been sent" });
      setCountdown(60);
    } catch (err: any) {
      toast({ variant: "destructive", title: "Resend failed", description: err.message || "Could not resend code" });
    } finally {
      setResending(false);
    }
  }, [pendingLoginId, countdown, toast]);

  if (!pendingLoginId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <img src={logoImg} alt="Protocol4" className="mx-auto mb-4 h-14 w-14 object-contain" />
            <h1 className="text-2xl font-bold" data-testid="text-error-title">Invalid Request</h1>
            <p className="text-sm text-muted-foreground" data-testid="text-error-message">Missing verification session</p>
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
          <h1 className="text-2xl font-bold" data-testid="text-verify-2fa-title">Two-Factor Verification</h1>
          <p className="text-sm text-muted-foreground">Enter the verification code sent to your device</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Verification Code</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Enter 6-digit code"
                          maxLength={6}
                          {...field}
                          data-testid="input-otp-code"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={loading} data-testid="button-submit-verify-otp">
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Verify
                </Button>
              </form>
            </Form>
            <div className="mt-4 text-center">
              <Button
                variant="ghost"
                size="sm"
                disabled={countdown > 0 || resending}
                onClick={handleResend}
                data-testid="button-resend-code"
              >
                {resending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {countdown > 0 ? `Resend code in ${countdown}s` : "Resend code"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
