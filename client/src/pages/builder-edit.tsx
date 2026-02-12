import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createQuizQuestionSchema } from "@shared/schema";
import { z } from "zod";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Save, Loader2, ArrowLeft, Send, Archive, Copy, Plus, Trash2, Eye, Pencil,
  CheckCircle, AlertTriangle, FileText, HelpCircle,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import type { ModuleTemplate, QuizQuestion } from "@shared/schema";

type QuestionForm = z.infer<typeof createQuizQuestionSchema>;

interface TrackLabel {
  id: string;
  name: string;
  orgId: string;
  createdAt: string;
}

interface BuilderData {
  module: ModuleTemplate;
  questions: QuizQuestion[];
}

export default function BuilderEditPage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [addQuestionOpen, setAddQuestionOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [editingContent, setEditingContent] = useState(false);
  const [contentDraft, setContentDraft] = useState("");
  const [titleDraft, setTitleDraft] = useState("");
  const [estMinDraft, setEstMinDraft] = useState(30);
  const [trackDraft, setTrackDraft] = useState("CUSTOM");
  const [editingMeta, setEditingMeta] = useState(false);

  const { data, isLoading } = useQuery<BuilderData>({
    queryKey: ["/api/builder/modules", moduleId],
  });

  const { data: customTracks } = useQuery<TrackLabel[]>({ queryKey: ["/api/builder/tracks"] });
  const allTrackOptions = ["CUSTOM", ...(customTracks?.map(t => t.name) || [])];

  const questionForm = useForm<QuestionForm>({
    resolver: zodResolver(createQuizQuestionSchema),
    defaultValues: { prompt: "", options: ["", "", "", ""], correctIndex: 0, explanation: "" },
  });

  const updateModuleMutation = useMutation({
    mutationFn: async (body: Record<string, any>) => {
      const res = await apiRequest("PATCH", `/api/builder/modules/${moduleId}`, body);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules", moduleId] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      toast({ title: "Module updated" });
      setEditingContent(false);
      setEditingMeta(false);
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/builder/modules/${moduleId}/publish`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules", moduleId] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      queryClient.invalidateQueries({ queryKey: ["/api/modules"] });
      toast({ title: "Module published successfully" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Cannot publish", description: err.message });
    },
  });

  const unpublishMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/builder/modules/${moduleId}/unpublish`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules", moduleId] });
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      queryClient.invalidateQueries({ queryKey: ["/api/modules"] });
      toast({ title: "Module archived" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const newVersionMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/builder/modules/${moduleId}/new-version`);
      return res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules"] });
      toast({ title: "New version created as draft" });
      navigate(`/app/builder/${result.id}`);
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const addQuestionMutation = useMutation({
    mutationFn: async (data: QuestionForm) => {
      const res = await apiRequest("POST", `/api/builder/modules/${moduleId}/questions`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules", moduleId] });
      setAddQuestionOpen(false);
      questionForm.reset({ prompt: "", options: ["", "", "", ""], correctIndex: 0, explanation: "" });
      toast({ title: "Question added" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
    },
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: async (questionId: string) => {
      await apiRequest("DELETE", `/api/builder/questions/${questionId}?moduleId=${moduleId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/builder/modules", moduleId] });
      toast({ title: "Question deleted" });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Failed", description: err.message });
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

  const { module: mod, questions } = data;
  const isDraft = mod.status === "DRAFT";
  const isPublished = mod.status === "PUBLISHED";
  const isArchived = mod.status === "ARCHIVED";
  const canPublish = isDraft && questions.length >= 5 && mod.contentMarkdown.trim().length >= 10;
  const isLibrary = mod.source === "LIBRARY";
  const isPlatformAdmin = user?.platformRole === "PLATFORM_ADMIN";
  const isReadOnly = isLibrary && !isPlatformAdmin;

  const trackLabel = (t: string) => {
    if (t === "HIPAA") return "HIPAA";
    if (t === "OSHA") return "OSHA";
    if (t === "CUSTOM") return "Custom";
    return t;
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/app/builder")} data-testid="button-back-builder">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="mb-1 flex items-center gap-2 flex-wrap">
              <Badge variant={mod.moduleTrack === "HIPAA" ? "default" : mod.moduleTrack === "OSHA" ? "secondary" : "outline"}>
                {trackLabel(mod.moduleTrack)}
              </Badge>
              <Badge variant={isDraft ? "outline" : isPublished ? "default" : "secondary"}>
                {mod.status}
              </Badge>
              <Badge variant="secondary">v{mod.version}</Badge>
            </div>
            <h1 className="text-2xl font-bold" data-testid="text-builder-module-title">{mod.title}</h1>
          </div>
        </div>
        {!isReadOnly && (
          <div className="flex flex-wrap items-center gap-2">
            {isDraft && (
              <Button onClick={() => publishMutation.mutate()} disabled={!canPublish || publishMutation.isPending} data-testid="button-publish">
                {publishMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Publish
              </Button>
            )}
            {isPublished && (
              <>
                <Button variant="outline" onClick={() => newVersionMutation.mutate()} disabled={newVersionMutation.isPending} data-testid="button-new-version">
                  {newVersionMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Copy className="mr-2 h-4 w-4" />}
                  New Version
                </Button>
                <Button variant="outline" onClick={() => unpublishMutation.mutate()} disabled={unpublishMutation.isPending} data-testid="button-archive">
                  <Archive className="mr-2 h-4 w-4" />
                  Archive
                </Button>
              </>
            )}
            {isArchived && (
              <Button variant="outline" onClick={() => newVersionMutation.mutate()} disabled={newVersionMutation.isPending} data-testid="button-new-version-archived">
                {newVersionMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Copy className="mr-2 h-4 w-4" />}
                New Version
              </Button>
            )}
          </div>
        )}
      </div>

      {isDraft && !canPublish && !isReadOnly && (
        <Card className="border-amber-200 dark:border-amber-800">
          <CardContent className="flex items-start gap-3 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div className="text-sm">
              <p className="font-medium">Before you can publish:</p>
              <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {mod.contentMarkdown.trim().length < 10 && <li>Add module content (at least 10 characters)</li>}
                {questions.length < 5 && <li>Add at least {5 - questions.length} more quiz question(s) ({questions.length}/5)</li>}
              </ul>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="content">
        <TabsList>
          <TabsTrigger value="content" data-testid="tab-content">
            <FileText className="mr-2 h-4 w-4" />
            Content
          </TabsTrigger>
          <TabsTrigger value="quiz" data-testid="tab-quiz">
            <HelpCircle className="mr-2 h-4 w-4" />
            Quiz ({questions.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="content" className="mt-4 space-y-4">
          {isDraft && !editingMeta && !isReadOnly && (
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Track: <span className="font-medium text-foreground">{trackLabel(mod.moduleTrack)}</span></p>
                  <p className="text-sm text-muted-foreground">Duration: <span className="font-medium text-foreground">{mod.estMinutes} min</span></p>
                </div>
                <Button variant="outline" size="sm" onClick={() => { setEditingMeta(true); setTitleDraft(mod.title); setEstMinDraft(mod.estMinutes); setTrackDraft(mod.moduleTrack); }} data-testid="button-edit-meta">
                  <Pencil className="mr-2 h-3 w-3" />
                  Edit Details
                </Button>
              </CardContent>
            </Card>
          )}

          {editingMeta && (
            <Card>
              <CardContent className="space-y-4 p-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Title</label>
                  <Input value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} data-testid="input-edit-title" />
                </div>
                <div className="flex gap-4 flex-wrap">
                  <div className="space-y-2 flex-1 min-w-[150px]">
                    <label className="text-sm font-medium">Track</label>
                    <Select value={trackDraft} onValueChange={setTrackDraft}>
                      <SelectTrigger data-testid="select-edit-track"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {allTrackOptions.map(t => (
                          <SelectItem key={t} value={t}>{t === "CUSTOM" ? "Custom" : t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 flex-1 min-w-[150px]">
                    <label className="text-sm font-medium">Duration (min)</label>
                    <Input type="number" value={estMinDraft} onChange={(e) => setEstMinDraft(parseInt(e.target.value) || 1)} data-testid="input-edit-duration" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => updateModuleMutation.mutate({ title: titleDraft, moduleTrack: trackDraft, estMinutes: estMinDraft })}
                    disabled={updateModuleMutation.isPending}
                    data-testid="button-save-meta"
                  >
                    {updateModuleMutation.isPending ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Save className="mr-2 h-3 w-3" />}
                    Save
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setEditingMeta(false)}>Cancel</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {!editingContent && !previewMode && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <h3 className="font-semibold">Module Content</h3>
                <div className="flex gap-2">
                  {isDraft && !isReadOnly && (
                    <Button variant="outline" size="sm" onClick={() => { setEditingContent(true); setContentDraft(mod.contentMarkdown); }} data-testid="button-edit-content">
                      <Pencil className="mr-2 h-3 w-3" />
                      Edit
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setPreviewMode(true)} data-testid="button-preview-content">
                    <Eye className="mr-2 h-3 w-3" />
                    Preview
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {mod.contentMarkdown.trim() ? (
                  <p className="text-sm text-muted-foreground">Content length: {mod.contentMarkdown.length} characters</p>
                ) : (
                  <p className="text-sm text-muted-foreground">No content yet. Click Edit to add HTML/markdown content.</p>
                )}
              </CardContent>
            </Card>
          )}

          {editingContent && (
            <Card>
              <CardHeader className="pb-2">
                <h3 className="font-semibold">Edit Content (Markdown)</h3>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  value={contentDraft}
                  onChange={(e) => setContentDraft(e.target.value)}
                  className="min-h-[300px] font-mono text-sm"
                  placeholder="<h2>Module Title</h2><p>Your training content here...</p>"
                  data-testid="textarea-content"
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => updateModuleMutation.mutate({ contentMarkdown: contentDraft })}
                    disabled={updateModuleMutation.isPending}
                    data-testid="button-save-content"
                  >
                    {updateModuleMutation.isPending ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Save className="mr-2 h-3 w-3" />}
                    Save Content
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setEditingContent(false)}>Cancel</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {previewMode && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <h3 className="font-semibold">Preview</h3>
                <Button variant="outline" size="sm" onClick={() => setPreviewMode(false)}>
                  Close Preview
                </Button>
              </CardHeader>
              <CardContent className="prose prose-sm dark:prose-invert max-w-none">
                <ReactMarkdown>{mod.contentMarkdown}</ReactMarkdown>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="quiz" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{questions.length} question(s) {questions.length < 5 && `(need at least 5 to publish)`}</p>
            {isDraft && !isReadOnly && (
              <Dialog open={addQuestionOpen} onOpenChange={setAddQuestionOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" data-testid="button-add-question">
                    <Plus className="mr-2 h-3 w-3" />
                    Add Question
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Add Quiz Question</DialogTitle>
                    <DialogDescription>Create a multiple choice question with at least 4 options.</DialogDescription>
                  </DialogHeader>
                  <Form {...questionForm}>
                    <form onSubmit={questionForm.handleSubmit((v) => addQuestionMutation.mutate(v))} className="space-y-4">
                      <FormField control={questionForm.control} name="prompt" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Question</FormLabel>
                          <FormControl>
                            <Textarea {...field} placeholder="Enter your question" data-testid="input-question-prompt" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      {[0, 1, 2, 3].map((i) => (
                        <FormField key={i} control={questionForm.control} name={`options.${i}`} render={({ field }) => (
                          <FormItem>
                            <FormLabel>Option {String.fromCharCode(65 + i)}</FormLabel>
                            <FormControl>
                              <Input {...field} placeholder={`Option ${String.fromCharCode(65 + i)}`} data-testid={`input-option-${i}`} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                      ))}
                      <FormField control={questionForm.control} name="correctIndex" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Correct Answer</FormLabel>
                          <Select onValueChange={(v) => field.onChange(parseInt(v))} value={String(field.value)}>
                            <FormControl><SelectTrigger data-testid="select-correct-answer"><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>
                              <SelectItem value="0">Option A</SelectItem>
                              <SelectItem value="1">Option B</SelectItem>
                              <SelectItem value="2">Option C</SelectItem>
                              <SelectItem value="3">Option D</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={questionForm.control} name="explanation" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Explanation (optional)</FormLabel>
                          <FormControl>
                            <Textarea {...field} placeholder="Why this answer is correct" data-testid="input-explanation" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <Button type="submit" className="w-full" disabled={addQuestionMutation.isPending} data-testid="button-submit-question">
                        {addQuestionMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Add Question
                      </Button>
                    </form>
                  </Form>
                </DialogContent>
              </Dialog>
            )}
          </div>

          {questions.length > 0 ? (
            <div className="space-y-3">
              {questions.map((q, i) => (
                <Card key={q.id} data-testid={`card-question-${q.id}`}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium mb-2">
                          <span className="text-muted-foreground mr-2">Q{i + 1}.</span>
                          {q.prompt}
                        </p>
                        <div className="grid gap-1 sm:grid-cols-2">
                          {(q.options as string[]).map((opt, oi) => (
                            <div key={oi} className={`flex items-center gap-2 rounded-md border p-2 text-sm ${oi === q.correctIndex ? "border-green-300 bg-green-50 dark:border-green-700 dark:bg-green-950" : ""}`}>
                              <span className="text-xs text-muted-foreground font-medium">{String.fromCharCode(65 + oi)}</span>
                              <span className="truncate">{opt}</span>
                              {oi === q.correctIndex && <CheckCircle className="ml-auto h-3.5 w-3.5 shrink-0 text-green-500" />}
                            </div>
                          ))}
                        </div>
                        {q.explanation && (
                          <p className="mt-2 text-xs text-muted-foreground">{q.explanation}</p>
                        )}
                      </div>
                      {isDraft && !isReadOnly && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteQuestionMutation.mutate(q.id)}
                          disabled={deleteQuestionMutation.isPending}
                          data-testid={`button-delete-question-${q.id}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center py-12 text-center">
              <HelpCircle className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">No quiz questions yet. Add at least 5 to publish.</p>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
