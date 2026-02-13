import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  FileText,
  Eye,
  Check,
  Clock,
  AlertTriangle,
  CheckCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";

interface MyAssignment {
  id: string;
  documentVersionId: string;
  assignedToUserId: string;
  assignedByUserId: string;
  dueAt: string | null;
  status: string;
  createdAt: string;
  documentId?: string;
  documentTitle?: string;
  versionNumber?: number;
  category?: string;
}

interface ComplianceDoc {
  id: string;
  title: string;
  category: string;
  status: string;
  description?: string;
  requireAnnualAck?: boolean;
  assignOnHire?: boolean;
}

function assignmentStatusBadge(status: string) {
  switch (status) {
    case "ACKNOWLEDGED":
      return (
        <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 no-default-hover-elevate no-default-active-elevate" data-testid="badge-acknowledged">
          <Check className="h-3 w-3 mr-1" />
          Acknowledged
        </Badge>
      );
    case "OVERDUE":
      return (
        <Badge variant="destructive" data-testid="badge-overdue">
          <AlertTriangle className="h-3 w-3 mr-1" />
          Overdue
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" data-testid="badge-assigned">
          <Clock className="h-3 w-3 mr-1" />
          Assigned
        </Badge>
      );
  }
}

export default function MyDocsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [ackDialogAssignment, setAckDialogAssignment] = useState<MyAssignment | null>(null);
  const [ackChecked, setAckChecked] = useState(false);

  const reackChecked = useRef(false);
  const { data: assignments, isLoading: assignmentsLoading } = useQuery<MyAssignment[]>({
    queryKey: ["/api/doc-assignments/mine"],
  });

  useEffect(() => {
    if (!reackChecked.current) {
      reackChecked.current = true;
      apiRequest("POST", "/api/doc-assignments/check-annual-reack")
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["/api/doc-assignments/mine"] });
        })
        .catch(() => {});
    }
  }, []);

  const { data: complianceDocs, isLoading: docsLoading } = useQuery<ComplianceDoc[]>({
    queryKey: ["/api/compliance-docs"],
  });

  const acknowledgeMutation = useMutation({
    mutationFn: async (assignmentId: string) => {
      await apiRequest("POST", `/api/doc-assignments/${assignmentId}/acknowledge`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/doc-assignments/mine"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-docs"] });
      toast({ title: "Document acknowledged" });
      setAckDialogAssignment(null);
      setAckChecked(false);
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const pending = (assignments || []).filter((a) => a.status !== "ACKNOWLEDGED");
  const completed = (assignments || []).filter((a) => a.status === "ACKNOWLEDGED");
  const publishedDocs = (complianceDocs || []).filter((d) => d.status === "PUBLISHED");

  const isLoading = assignmentsLoading || docsLoading;

  function renderPolicyList(items: ComplianceDoc[]) {
    if (items.length === 0) {
      return (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <FileText className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground" data-testid="text-no-policies">
              No published office policies available.
            </p>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="space-y-2">
        {items.map((doc) => (
          <Card key={doc.id} data-testid={`card-policy-${doc.id}`}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium" data-testid={`text-policy-title-${doc.id}`}>
                      {doc.title}
                    </p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                      {doc.category && (
                        <span data-testid={`text-policy-category-${doc.id}`}>{doc.category}</span>
                      )}
                      {doc.description && (
                        <span className="truncate max-w-xs">{doc.description}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="secondary" className="no-default-hover-elevate no-default-active-elevate" data-testid={`badge-published-${doc.id}`}>
                    Published
                  </Badge>
                  <Link href={`/app/docs/${doc.id}?readonly=1`}>
                    <Button size="sm" variant="ghost" data-testid={`button-view-policy-${doc.id}`}>
                      <Eye className="h-4 w-4 mr-1" />
                      View
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  function renderAssignmentList(items: MyAssignment[], isCompleted: boolean) {
    if (items.length === 0) {
      return (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            {isCompleted ? (
              <CheckCircle className="mb-3 h-10 w-10 text-muted-foreground" />
            ) : (
              <FileText className="mb-3 h-10 w-10 text-muted-foreground" />
            )}
            <p className="text-sm text-muted-foreground">
              {isCompleted
                ? "No acknowledged documents yet."
                : "No pending documents to review."}
            </p>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="space-y-2">
        {items.map((assignment) => (
          <Card
            key={assignment.id}
            className={isCompleted ? "opacity-70" : ""}
            data-testid={`card-assignment-${assignment.id}`}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {isCompleted ? (
                    <CheckCircle className="h-5 w-5 shrink-0 text-green-500" />
                  ) : (
                    <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium" data-testid={`text-assignment-title-${assignment.id}`}>
                      {assignment.documentTitle || `Document #${assignment.documentId || assignment.documentVersionId}`}
                    </p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                      {assignment.versionNumber && (
                        <span data-testid={`text-assignment-version-${assignment.id}`}>
                          v{assignment.versionNumber}
                        </span>
                      )}
                      {assignment.category && (
                        <span>{assignment.category}</span>
                      )}
                      {assignment.dueAt && (
                        <span data-testid={`text-assignment-due-${assignment.id}`}>
                          Due: {new Date(assignment.dueAt).toLocaleDateString()}
                        </span>
                      )}
                      <span>
                        Assigned: {new Date(assignment.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {assignmentStatusBadge(assignment.status)}
                  {assignment.documentId && (
                    <Link href={`/app/docs/${assignment.documentId}?readonly=1`}>
                      <Button size="sm" variant="ghost" data-testid={`button-view-assignment-${assignment.id}`}>
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>
                    </Link>
                  )}
                  {!isCompleted && (
                    <Button
                      size="sm"
                      onClick={() => {
                        setAckDialogAssignment(assignment);
                        setAckChecked(false);
                      }}
                      data-testid={`button-acknowledge-${assignment.id}`}
                    >
                      <Check className="h-4 w-4 mr-1" />
                      Acknowledge
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6" data-testid="page-office-policies">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-page-title">
          Office Policies
        </h1>
        <p className="text-muted-foreground">
          View office policies and acknowledge assigned compliance documents
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : (
        <Tabs defaultValue="policies" data-testid="tabs-office-policies">
          <TabsList>
            <TabsTrigger value="policies" data-testid="tab-all-policies">
              Office Policies
              {publishedDocs.length > 0 && (
                <Badge variant="outline" className="ml-2">{publishedDocs.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="pending" data-testid="tab-pending-ack">
              Pending Acknowledgements
              {pending.length > 0 && (
                <Badge variant="secondary" className="ml-2">{pending.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="completed" data-testid="tab-completed-ack">
              Completed
              {completed.length > 0 && (
                <Badge variant="outline" className="ml-2">{completed.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="policies" className="mt-4">
            {renderPolicyList(publishedDocs)}
          </TabsContent>

          <TabsContent value="pending" className="mt-4">
            {renderAssignmentList(pending, false)}
          </TabsContent>

          <TabsContent value="completed" className="mt-4">
            {renderAssignmentList(completed, true)}
          </TabsContent>
        </Tabs>
      )}

      <Dialog
        open={!!ackDialogAssignment}
        onOpenChange={(open) => {
          if (!open) {
            setAckDialogAssignment(null);
            setAckChecked(false);
          }
        }}
      >
        <DialogContent data-testid="dialog-acknowledge">
          <DialogHeader>
            <DialogTitle>Acknowledge Document</DialogTitle>
            <DialogDescription>
              {ackDialogAssignment?.documentTitle || "Compliance Document"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm" data-testid="text-ack-statement">
              I acknowledge that I have read and understand this document.
            </p>
            <label className="flex items-start gap-3 cursor-pointer">
              <Checkbox
                checked={ackChecked}
                onCheckedChange={(checked) => setAckChecked(!!checked)}
                data-testid="checkbox-acknowledge"
              />
              <span className="text-sm">
                I confirm that I have read and understood the contents of this document.
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setAckDialogAssignment(null);
                setAckChecked(false);
              }}
              data-testid="button-cancel-acknowledge"
            >
              Cancel
            </Button>
            <Button
              onClick={() => ackDialogAssignment && acknowledgeMutation.mutate(ackDialogAssignment.id)}
              disabled={!ackChecked || acknowledgeMutation.isPending}
              data-testid="button-submit-acknowledge"
            >
              <Check className="h-4 w-4 mr-2" />
              Acknowledge
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
