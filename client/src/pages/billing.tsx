import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { CreditCard, CheckCircle, Users } from "lucide-react";

interface BillingData {
  plan: string;
  staffCount: number;
  pricePerStaff: number;
  totalMonthly: number;
}

export default function BillingPage() {
  const { data, isLoading } = useQuery<BillingData>({ queryKey: ["/api/billing"] });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!data) return null;

  const features = [
    "Unlimited HIPAA & OSHA training modules",
    "Automated certificate generation",
    "Compliance dashboard & risk scoring",
    "Audit pack exports",
    "Smart reminders & notifications",
    "6+ year record retention",
    "Multi-role access control",
  ];

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-billing-title">Billing</h1>
        <p className="text-muted-foreground">Manage your subscription plan</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center gap-2 pb-4">
            <CreditCard className="h-5 w-5 text-primary" />
            <div>
              <h2 className="font-semibold">Current Plan</h2>
              <p className="text-sm text-muted-foreground">Your subscription details</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <Badge variant="default" className="mb-2">{data.plan}</Badge>
                <p className="text-3xl font-bold">${data.totalMonthly}<span className="text-base font-normal text-muted-foreground">/mo</span></p>
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2"><Users className="h-4 w-4 text-muted-foreground" />Active Staff</span>
                <span className="font-medium">{data.staffCount}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>Price per Staff</span>
                <span className="font-medium">${data.pricePerStaff}/mo</span>
              </div>
            </div>

            <Button variant="outline" className="w-full" disabled data-testid="button-manage-billing">
              Manage Subscription (Coming Soon)
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <h2 className="font-semibold">Plan Features</h2>
            <p className="text-sm text-muted-foreground">Everything included in your plan</p>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {features.map((feature) => (
                <li key={feature} className="flex items-center gap-3 text-sm">
                  <CheckCircle className="h-4 w-4 shrink-0 text-green-500" />
                  {feature}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
