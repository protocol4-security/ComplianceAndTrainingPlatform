import { useState, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import logoImg from "@assets/Transparent_Logo_1770822581443.png";

export default function VerifyEmailPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");

  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setErrorMessage("Invalid or missing verification link");
      return;
    }

    const verify = async () => {
      try {
        const res = await apiRequest("POST", "/api/auth/verify-email", { token });
        const data = await res.json();
        if (data.id) {
          queryClient.setQueryData(["/api/auth/me"], data);
        }
        setStatus("success");
        setTimeout(() => {
          setLocation("/app");
        }, 2000);
      } catch (err: any) {
        setStatus("error");
        setErrorMessage(err.message || "Verification failed");
      }
    };

    verify();
  }, [token, setLocation, queryClient]);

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
          <h1 className="text-2xl font-bold" data-testid="text-verify-email-title">Email Verification</h1>
        </div>

        <Card>
          <CardContent className="pt-6">
            {status === "loading" && (
              <div className="flex flex-col items-center gap-4 py-8" data-testid="status-verifying">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Verifying your email...</p>
              </div>
            )}
            {status === "success" && (
              <div className="flex flex-col items-center gap-4 py-8" data-testid="status-success">
                <CheckCircle2 className="h-12 w-12 text-green-500" />
                <div className="text-center">
                  <p className="font-semibold">Email verified successfully!</p>
                  <p className="text-sm text-muted-foreground mt-1">Redirecting to your dashboard...</p>
                </div>
              </div>
            )}
            {status === "error" && (
              <div className="flex flex-col items-center gap-4 py-8" data-testid="status-error">
                <XCircle className="h-12 w-12 text-destructive" />
                <div className="text-center">
                  <p className="font-semibold">Verification Failed</p>
                  <p className="text-sm text-muted-foreground mt-1">{errorMessage}</p>
                </div>
                <Link href="/login">
                  <Button variant="outline" data-testid="button-go-to-login">Go to Login</Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
