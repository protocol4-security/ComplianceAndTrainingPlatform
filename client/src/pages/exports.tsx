import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, Loader2, Package, FileArchive } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { ExportJob } from "@shared/schema";

const EXPORT_SECTIONS = [
  { key: "trainingRecords", label: "Training Records" },
  { key: "complianceDocuments", label: "Compliance Documents" },
  { key: "certificates", label: "Certificates" },
  { key: "staffRoster", label: "Staff Roster" },
  { key: "policies", label: "Policies" },
  { key: "acknowledgmentLogs", label: "Acknowledgment Logs" },
] as const;

export default function ExportsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setMonth(0, 1);
    return d.toISOString().split("T")[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split("T")[0]);
  const [selectedSections, setSelectedSections] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {};
    EXPORT_SECTIONS.forEach((s) => { defaults[s.key] = true; });
    return defaults;
  });

  const toggleSection = (key: string) => {
    setSelectedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const selectedCount = Object.values(selectedSections).filter(Boolean).length;

  const { data: exports, isLoading } = useQuery<ExportJob[]>({ queryKey: ["/api/exports"] });

  const exportMutation = useMutation({
    mutationFn: async () => {
      const sections = Object.entries(selectedSections)
        .filter(([, v]) => v)
        .map(([k]) => k);
      const res = await apiRequest("POST", "/api/exports", { dateFrom, dateTo, sections });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/exports"] });
      toast({ title: "Audit pack generated", description: "Your audit pack ZIP is ready for download." });
    },
    onError: (err: any) => {
      toast({ variant: "destructive", title: "Export failed", description: err.message });
    },
  });

  const handleDownload = (exportId: string) => {
    window.open(`/api/exports/${exportId}/download`, "_blank");
  };

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-exports-title">Audit Pack Exports</h1>
        <p className="text-muted-foreground">Generate compliance documentation for auditors</p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2 pb-2">
          <Package className="h-5 w-5 text-primary" />
          <div>
            <h3 className="font-semibold">Generate Audit Pack</h3>
            <p className="text-sm text-muted-foreground">Includes compliance summary, staff roster, training records, certificates, evidence files, and audit log — all bundled as a downloadable ZIP</p>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium">Include in Export</label>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {EXPORT_SECTIONS.map((section) => (
                <label
                  key={section.key}
                  className="flex items-center gap-2 cursor-pointer text-sm"
                  data-testid={`checkbox-section-${section.key}`}
                >
                  <Checkbox
                    checked={selectedSections[section.key]}
                    onCheckedChange={() => toggleSection(section.key)}
                  />
                  {section.label}
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Date From</label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                data-testid="input-date-from"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Date To</label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                data-testid="input-date-to"
              />
            </div>
            <Button onClick={() => exportMutation.mutate()} disabled={exportMutation.isPending || selectedCount === 0} data-testid="button-generate-export">
              {exportMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Generate Export ({selectedCount})
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <h3 className="font-semibold">Export History</h3>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date Range</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Download</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exports?.map((exp) => (
                <TableRow key={exp.id} data-testid={`row-export-${exp.id}`}>
                  <TableCell className="text-sm">
                    {exp.dateFrom ? new Date(exp.dateFrom).toLocaleDateString() : "-"} to{" "}
                    {exp.dateTo ? new Date(exp.dateTo).toLocaleDateString() : "-"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={exp.status === "COMPLETED" ? "default" : "secondary"}>
                      {exp.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(exp.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    {exp.status === "COMPLETED" && exp.zipPath ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownload(exp.id)}
                        data-testid={`button-download-export-${exp.id}`}
                      >
                        <FileArchive className="mr-2 h-4 w-4" />
                        Download ZIP
                      </Button>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {(!exports || exports.length === 0) && (
                <TableRow>
                  <TableCell colSpan={4} className="py-12 text-center text-muted-foreground">
                    <Download className="mx-auto mb-2 h-8 w-8 opacity-50" />
                    No exports yet
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
