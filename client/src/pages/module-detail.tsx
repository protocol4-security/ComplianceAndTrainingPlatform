import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  BookOpen,
  Clock,
  CheckCircle,
  XCircle,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Award,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import type { ModuleTemplate, QuizQuestion, Assignment, QuizAttempt } from "@shared/schema";

interface ModuleDetailData {
  module: ModuleTemplate;
  questions: QuizQuestion[];
  assignment: Assignment | null;
  attempts: QuizAttempt[];
  certificate: { id: string; certificateNumber: string; issuedAt: string } | null;
}

function splitContentPages(markdown: string): string[] {
  const pages = markdown.split(/\n---\n/).map((p) => p.trim()).filter(Boolean);
  return pages.length > 0 ? pages : [markdown];
}

export default function ModuleDetailPage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [view, setView] = useState<"content" | "quiz" | "results">("content");
  const [contentPage, setContentPage] = useState(0);
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<QuizAttempt | null>(null);

  const selectAnswer = (questionIndex: number, answerIndex: number) => {
    setAnswers((prev) => ({ ...prev, [questionIndex]: answerIndex }));
  };

  const navigateToQuestion = (qIdx: number) => {
    setCurrentQ(qIdx);
    if (answers[qIdx] === undefined) {
      selectAnswer(qIdx, 0);
    }
  };

  const { data, isLoading } = useQuery<ModuleDetailData>({
    queryKey: ["/api/modules", moduleId],
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!data?.assignment) throw new Error("No assignment found");
      const answerArr = data.questions.map((q, i) => ({
        questionId: q.id,
        selectedIndex: answers[i] ?? -1,
        correct: (answers[i] ?? -1) === q.correctIndex,
      }));
      const res = await apiRequest("POST", `/api/assignments/${data.assignment.id}/submit-quiz`, {
        answers: answerArr,
      });
      return res.json();
    },
    onSuccess: (result) => {
      setQuizResult(result);
      setView("results");
      queryClient.invalidateQueries({ queryKey: ["/api/modules", moduleId] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Submit failed", description: err.message });
    },
  });

  const startQuizMutation = useMutation({
    mutationFn: async () => {
      if (!data?.assignment) {
        await apiRequest("POST", "/api/assignments/self-assign", { moduleTemplateId: moduleId });
      }
      return true;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/modules", moduleId] });
      setAnswers({ 0: 0 });
      setCurrentQ(0);
      setView("quiz");
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!data) return null;

  const { module: mod, questions, assignment, attempts, certificate } = data;
  const totalQuestions = questions.length;
  const quizProgress = totalQuestions > 0 ? ((currentQ + 1) / totalQuestions) * 100 : 0;

  const pages = splitContentPages(mod.contentMarkdown);
  const totalPages = pages.length;
  const contentProgress = totalPages > 0 ? ((contentPage + 1) / totalPages) * 100 : 100;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge variant={mod.moduleTrack === "HIPAA" ? "default" : mod.moduleTrack === "OSHA" ? "secondary" : "outline"}>
              {mod.moduleTrack || mod.track}
            </Badge>
            <span className="text-xs text-muted-foreground">v{mod.version}</span>
          </div>
          <h1 className="text-2xl font-bold" data-testid="text-module-title">{mod.title}</h1>
          <div className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{mod.estMinutes} min</span>
            <span className="flex items-center gap-1"><BookOpen className="h-3.5 w-3.5" />{totalQuestions} questions</span>
          </div>
        </div>
        {assignment && (
          <Badge variant={
            assignment.status === "COMPLETED" ? "default" :
            assignment.status === "OVERDUE" ? "destructive" :
            "secondary"
          }>
            {assignment.status.replace("_", " ")}
          </Badge>
        )}
      </div>

      {view === "content" && (
        <>
          <Card>
            <CardHeader className="space-y-3 pb-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground" data-testid="text-page-indicator">
                  Page {contentPage + 1} of {totalPages}
                </p>
                <p className="text-sm font-medium">{Math.round(contentProgress)}%</p>
              </div>
              <Progress value={contentProgress} className="h-2" />
            </CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown>{pages[contentPage]}</ReactMarkdown>
            </CardContent>
            <div className="flex items-center justify-between border-t p-4">
              <Button
                variant="outline"
                onClick={() => setContentPage(Math.max(0, contentPage - 1))}
                disabled={contentPage === 0}
                data-testid="button-prev-page"
              >
                <ChevronLeft className="mr-2 h-4 w-4" />
                Previous
              </Button>
              <div className="flex gap-1.5">
                {pages.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setContentPage(i)}
                    className={`h-2 rounded-full transition-all ${
                      i === contentPage ? "w-6 bg-primary" : "w-2 bg-muted-foreground/30"
                    }`}
                    data-testid={`button-page-dot-${i}`}
                    aria-label={`Go to page ${i + 1}`}
                  />
                ))}
              </div>
              {contentPage < totalPages - 1 ? (
                <Button
                  onClick={() => setContentPage(contentPage + 1)}
                  data-testid="button-next-page"
                >
                  Next
                  <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button
                  onClick={() => startQuizMutation.mutate()}
                  disabled={startQuizMutation.isPending}
                  data-testid="button-start-quiz"
                >
                  {startQuizMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {attempts.length > 0 ? (
                    <>
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Retake Quiz
                    </>
                  ) : (
                    <>
                      <ArrowRight className="mr-2 h-4 w-4" />
                      Start Quiz
                    </>
                  )}
                </Button>
              )}
            </div>
          </Card>

          {certificate && (
            <Card className="border-green-200 dark:border-green-800">
              <CardContent className="flex items-center gap-4 p-6">
                <Award className="h-8 w-8 text-green-500" />
                <div className="flex-1">
                  <p className="font-semibold text-green-700 dark:text-green-400">Certificate Earned</p>
                  <p className="text-sm text-muted-foreground">
                    Certificate #{certificate.certificateNumber} - Issued {new Date(certificate.issuedAt).toLocaleDateString()}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {attempts.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <h3 className="font-semibold">Previous Attempts</h3>
              </CardHeader>
              <CardContent className="space-y-2">
                {attempts.map((att, i) => (
                  <div key={att.id} className="flex items-center justify-between rounded-md border p-3">
                    <div className="flex items-center gap-3">
                      {att.passed ? (
                        <CheckCircle className="h-5 w-5 text-green-500" />
                      ) : (
                        <XCircle className="h-5 w-5 text-red-500" />
                      )}
                      <div>
                        <p className="text-sm font-medium">Attempt {i + 1}</p>
                        <p className="text-xs text-muted-foreground">
                          {att.completedAt ? new Date(att.completedAt).toLocaleString() : "In progress"}
                        </p>
                      </div>
                    </div>
                    <Badge variant={att.passed ? "default" : "destructive"}>
                      {att.score}%
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {view === "quiz" && questions.length > 0 && (
        <Card>
          <CardHeader className="space-y-3 pb-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Question {currentQ + 1} of {totalQuestions}</p>
              <p className="text-sm font-medium">{Math.round(quizProgress)}%</p>
            </div>
            <Progress value={quizProgress} className="h-2" />
          </CardHeader>
          <CardContent className="space-y-6">
            <h3 className="text-lg font-medium" data-testid="text-question">{questions[currentQ].prompt}</h3>
            <RadioGroup
              value={answers[currentQ]?.toString()}
              onValueChange={(val) => setAnswers({ ...answers, [currentQ]: parseInt(val) })}
            >
              {(questions[currentQ].options as string[]).map((opt, i) => (
                <div key={i} className="flex items-center gap-3 rounded-md border p-3 hover-elevate">
                  <RadioGroupItem value={String(i)} id={`q-${currentQ}-${i}`} data-testid={`radio-option-${i}`} />
                  <Label htmlFor={`q-${currentQ}-${i}`} className="flex-1 cursor-pointer text-sm">{opt}</Label>
                </div>
              ))}
            </RadioGroup>

            <Separator />

            <div className="flex justify-between">
              <Button
                variant="outline"
                onClick={() => navigateToQuestion(Math.max(0, currentQ - 1))}
                disabled={currentQ === 0}
                data-testid="button-prev-question"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Previous
              </Button>
              {currentQ < totalQuestions - 1 ? (
                <Button
                  onClick={() => navigateToQuestion(currentQ + 1)}
                  disabled={answers[currentQ] === undefined}
                  data-testid="button-next-question"
                >
                  Next
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button
                  onClick={() => submitMutation.mutate()}
                  disabled={submitMutation.isPending || Object.keys(answers).length < totalQuestions}
                  data-testid="button-submit-quiz"
                >
                  {submitMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Submit Quiz
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {view === "results" && quizResult && (
        <Card>
          <CardContent className="flex flex-col items-center py-12 text-center">
            {quizResult.passed ? (
              <>
                <CheckCircle className="mb-4 h-16 w-16 text-green-500" />
                <h2 className="mb-2 text-2xl font-bold">Congratulations!</h2>
                <p className="mb-1 text-lg">You passed with a score of <span className="font-bold text-green-600">{quizResult.score}%</span></p>
                <p className="text-sm text-muted-foreground">Your certificate has been generated.</p>
              </>
            ) : (
              <>
                <XCircle className="mb-4 h-16 w-16 text-red-500" />
                <h2 className="mb-2 text-2xl font-bold">Not Quite</h2>
                <p className="mb-1 text-lg">Your score: <span className="font-bold text-red-600">{quizResult.score}%</span></p>
                <p className="text-sm text-muted-foreground">You need 80% to pass. Review the material and try again.</p>
              </>
            )}
            <div className="mt-6 flex gap-3">
              <Button variant="outline" onClick={() => { setView("content"); setQuizResult(null); setContentPage(0); }} data-testid="button-back-to-content">
                Back to Module
              </Button>
              {!quizResult.passed && (
                <Button onClick={() => { setAnswers({ 0: 0 }); setCurrentQ(0); setView("quiz"); setQuizResult(null); }} data-testid="button-retake">
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Retake Quiz
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
