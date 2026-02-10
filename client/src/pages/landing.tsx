import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Shield,
  BookOpen,
  Award,
  BarChart3,
  Clock,
  Download,
  Users,
  CheckCircle,
  ArrowRight,
  Moon,
  Sun,
} from "lucide-react";
import { useTheme } from "@/lib/theme";
import { useAuth } from "@/lib/auth";

const features = [
  {
    icon: BookOpen,
    title: "HIPAA & OSHA Training",
    description: "Pre-built training modules covering Privacy Rule, Security Rule, Bloodborne Pathogens, and more.",
  },
  {
    icon: Award,
    title: "Automated Certificates",
    description: "Generate completion certificates instantly when staff pass their training quizzes.",
  },
  {
    icon: BarChart3,
    title: "Risk Dashboard",
    description: "Real-time compliance scoring with actionable insights to reduce audit risk.",
  },
  {
    icon: Clock,
    title: "Smart Reminders",
    description: "Automated alerts for upcoming deadlines and overdue training assignments.",
  },
  {
    icon: Download,
    title: "Audit-Ready Exports",
    description: "One-click audit pack with training logs, certificates, and compliance summaries.",
  },
  {
    icon: Users,
    title: "Staff Management",
    description: "Invite team members, assign roles, and track training progress at a glance.",
  },
];

const steps = [
  { step: "1", title: "Create Your Practice", desc: "Sign up and add your dental office details in minutes." },
  { step: "2", title: "Add Your Team", desc: "Invite staff and assign roles and job functions." },
  { step: "3", title: "Assign Training", desc: "Select modules and set deadlines for compliance." },
  { step: "4", title: "Stay Compliant", desc: "Track progress, generate certificates, and export audit packs." },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary">
              <Shield className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-semibold">Protocol4</span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="icon" variant="ghost" onClick={toggleTheme} data-testid="button-landing-theme">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            {user ? (
              <Link href="/app">
                <Button data-testid="button-go-to-app">Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" data-testid="button-login">Log In</Button>
                </Link>
                <Link href="/signup">
                  <Button data-testid="button-signup">Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-20 text-center">
        <Badge variant="secondary" className="mb-6">
          HIPAA + OSHA Compliance Made Simple
        </Badge>
        <h1 className="mb-4 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
          Dental Compliance
          <br />
          <span className="text-primary">Without the Complexity</span>
        </h1>
        <p className="mx-auto mb-8 max-w-2xl text-lg text-muted-foreground">
          Protocol4 keeps your dental practice audit-ready with automated training, smart reminders, and one-click compliance reports. No more spreadsheets, no more guesswork.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/signup">
            <Button size="lg" data-testid="button-hero-signup">
              Start Free Trial
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
          <Link href="/login">
            <Button size="lg" variant="outline" data-testid="button-hero-login">
              Sign In to Demo
            </Button>
          </Link>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          Demo account: demo@protocol4.com / demo123
        </p>
      </section>

      <section className="border-t bg-card/50 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-12 text-center">
            <h2 className="mb-3 text-3xl font-bold">Everything You Need for Compliance</h2>
            <p className="text-muted-foreground">Purpose-built for dental offices managing HIPAA and OSHA requirements.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <Card key={f.title} className="hover-elevate">
                <CardContent className="p-6">
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md bg-primary/10">
                    <f.icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 font-semibold">{f.title}</h3>
                  <p className="text-sm text-muted-foreground">{f.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-12 text-center">
            <h2 className="mb-3 text-3xl font-bold">Get Compliant in 4 Steps</h2>
            <p className="text-muted-foreground">From signup to audit-ready in under an hour.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <div key={s.step} className="text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
                  {s.step}
                </div>
                <h3 className="mb-2 font-semibold">{s.title}</h3>
                <p className="text-sm text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t bg-card/50 py-20">
        <div className="mx-auto max-w-4xl px-4 text-center">
          <div className="mx-auto mb-8 flex justify-center">
            <div className="flex -space-x-1">
              {[CheckCircle, CheckCircle, CheckCircle].map((Icon, i) => (
                <div key={i} className="flex h-8 w-8 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30">
                  <Icon className="h-4 w-4 text-green-600 dark:text-green-400" />
                </div>
              ))}
            </div>
          </div>
          <h2 className="mb-3 text-3xl font-bold">Ready to Simplify Compliance?</h2>
          <p className="mb-8 text-muted-foreground">
            Join dental practices that trust Protocol4 for their HIPAA and OSHA training needs.
          </p>
          <Link href="/signup">
            <Button size="lg" data-testid="button-cta-signup">
              Get Started Today
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      <footer className="border-t py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">Protocol4 Compliance</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Built for dental offices. Not a substitute for legal counsel.
          </p>
        </div>
      </footer>
    </div>
  );
}
