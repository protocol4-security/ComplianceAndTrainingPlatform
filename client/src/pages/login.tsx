import { useState, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema } from "@shared/schema";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import logoImg from "@assets/Transparent_Logo_1770822581443.png";

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const queryClient = useQueryClient();

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  useEffect(() => {
    if (!authLoading && user) {
      setLocation(user.platformRole === "PLATFORM_ADMIN" ? "/admin" : "/app");
    }
  }, [user, authLoading, setLocation]);

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    setResending(true);
    try {
      await apiRequest("POST", "/api/auth/resend-verification", { email: unverifiedEmail });
      toast({ title: "Verification email sent", description: "Check your inbox for a new verification link." });
    } catch {
      toast({ variant: "destructive", title: "Failed to resend verification email" });
    } finally {
      setResending(false);
    }
  };

  const onSubmit = async (data: LoginForm) => {
    setLoading(true);
    setUnverifiedEmail(null);
    try {
      const res = await apiRequest("POST", "/api/auth/login", data);
      const result = await res.json();
      if (result.mustChangePassword) {
        setLocation(`/force-change-password?userId=${result.userId}`);
        return;
      }
      if (result.requires2FA) {
        setLocation(`/verify-2fa?pendingLoginId=${result.pendingLoginId}`);
        return;
      }
      queryClient.setQueryData(["/api/auth/me"], result);
    } catch (err: any) {
      if (err.message?.includes("verify your email")) {
        setUnverifiedEmail(data.email);
      } else {
        toast({ variant: "destructive", title: "Login failed", description: err.message || "Invalid credentials" });
      }
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (user) {
    return null;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/">
            <Button variant="ghost" size="sm" className="mb-4" data-testid="link-back-home">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Home
            </Button>
          </Link>
          <img src={logoImg} alt="Protocol4" className="mx-auto mb-4 h-14 w-14 object-contain" />
          <h1 className="text-2xl font-bold" data-testid="text-login-title">Welcome Back</h1>
          <p className="text-sm text-muted-foreground">Sign in to your Protocol4 account</p>
        </div>

        <Card>
          <CardHeader className="pb-4">
            <p className="text-xs text-muted-foreground text-center">
              Demo: demo@protocol4.com / demo123
            </p>
          </CardHeader>
          <CardContent>
            {unverifiedEmail && (
              <div className="mb-4 rounded-md border border-primary/20 bg-primary/5 p-4" data-testid="banner-email-not-verified">
                <div className="flex items-start gap-3">
                  <Mail className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Email not verified</p>
                    <p className="text-sm text-muted-foreground">
                      Please check your inbox at <strong>{unverifiedEmail}</strong> and click the verification link.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleResendVerification}
                      disabled={resending}
                      data-testid="button-resend-verification"
                    >
                      {resending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Resend Verification Email
                    </Button>
                  </div>
                </div>
              </div>
            )}
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input placeholder="you@practice.com" {...field} data-testid="input-email" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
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
                <div className="text-right">
                  <Link href="/forgot-password" className="text-sm text-primary hover:underline" data-testid="link-forgot-password">
                    Forgot password?
                  </Link>
                </div>
                <Button type="submit" className="w-full" disabled={loading} data-testid="button-submit-login">
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Sign In
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted-foreground">
          Don't have an account?{" "}
          <Link href="/signup" className="font-medium text-primary hover:underline" data-testid="link-signup">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
