import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { FileText, Award, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

interface TrainingRecord {
  id: string;
  userName: string;
  userEmail: string;
  moduleTitle: string;
  track: string;
  status: string;
  score: number | null;
  completedAt: string | null;
  dueDate: string | null;
  certificateNumber: string | null;
}

interface CertificateRecord {
  id: string;
  userName: string;
  moduleTitle: string;
  track: string;
  certificateNumber: string;
  issuedAt: string;
}

interface RecordsData {
  trainingLogs: TrainingRecord[];
  certificates: CertificateRecord[];
}

export default function RecordsPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<RecordsData>({ queryKey: ["/api/records"] });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!data) return null;

  const statusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED": return <Badge variant="default">Completed</Badge>;
      case "IN_PROGRESS": return <Badge variant="secondary">In Progress</Badge>;
      case "OVERDUE": return <Badge variant="destructive">Overdue</Badge>;
      default: return <Badge variant="outline">Not Started</Badge>;
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-records-title">Compliance Records</h1>
        <p className="text-muted-foreground">Training logs and certificates - retained for 6+ years</p>
      </div>

      <Tabs defaultValue="training">
        <TabsList>
          <TabsTrigger value="training" data-testid="tab-training-logs">
            <FileText className="mr-2 h-4 w-4" />
            Training Logs ({data.trainingLogs.length})
          </TabsTrigger>
          <TabsTrigger value="certificates" data-testid="tab-certificates">
            <Award className="mr-2 h-4 w-4" />
            Certificates ({data.certificates.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="training" className="mt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff Member</TableHead>
                    <TableHead>Module</TableHead>
                    <TableHead>Track</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Completed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.trainingLogs.map((log) => (
                    <TableRow key={log.id} data-testid={`row-training-${log.id}`}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Avatar className="h-7 w-7">
                            <AvatarFallback className="text-xs bg-primary/10 text-primary">
                              {log.userName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm">{log.userName}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{log.moduleTitle}</TableCell>
                      <TableCell><Badge variant="secondary" className="text-xs">{log.track}</Badge></TableCell>
                      <TableCell>{statusBadge(log.status)}</TableCell>
                      <TableCell className="text-sm">{log.score != null ? `${log.score}%` : "-"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {log.dueDate ? new Date(log.dueDate).toLocaleDateString() : "-"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {log.completedAt ? new Date(log.completedAt).toLocaleDateString() : "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {data.trainingLogs.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                        <FileText className="mx-auto mb-2 h-8 w-8 opacity-50" />
                        No training records yet
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="certificates" className="mt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff Member</TableHead>
                    <TableHead>Module</TableHead>
                    <TableHead>Track</TableHead>
                    <TableHead>Certificate #</TableHead>
                    <TableHead>Issued Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.certificates.map((cert) => (
                    <TableRow key={cert.id} data-testid={`row-cert-${cert.id}`}>
                      <TableCell className="text-sm font-medium">{cert.userName}</TableCell>
                      <TableCell className="text-sm">{cert.moduleTitle}</TableCell>
                      <TableCell><Badge variant="secondary" className="text-xs">{cert.track}</Badge></TableCell>
                      <TableCell>
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{cert.certificateNumber}</code>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(cert.issuedAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                  {data.certificates.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                        <Award className="mx-auto mb-2 h-8 w-8 opacity-50" />
                        No certificates issued yet
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
