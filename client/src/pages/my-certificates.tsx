import { useMemo, useRef, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Award, Clock, Printer } from "lucide-react";
import { useAuth } from "@/lib/auth";
import type { Certificate } from "@shared/schema";
import logoImg from "@assets/Transparent_Logo_1770822581443.png";

interface EnrichedCertificate extends Certificate {
  moduleName: string;
  moduleTrack: string;
  userName: string;
  orgName: string;
}

export default function MyCertificatesPage() {
  const { user } = useAuth();
  const [printCert, setPrintCert] = useState<EnrichedCertificate | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string>("");

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        setLogoDataUrl(canvas.toDataURL("image/png"));
      }
    };
    img.src = logoImg;
  }, []);

  const { data: certificates, isLoading } = useQuery<EnrichedCertificate[]>({
    queryKey: ["/api/my-certificates"],
  });

  const certsByYear = useMemo(() => {
    if (!certificates?.length) return {};
    const grouped: Record<number, EnrichedCertificate[]> = {};
    for (const cert of certificates) {
      const year = new Date(cert.issuedAt).getFullYear();
      if (!grouped[year]) grouped[year] = [];
      grouped[year].push(cert);
    }
    return grouped;
  }, [certificates]);

  const sortedYears = useMemo(() => {
    return Object.keys(certsByYear)
      .map(Number)
      .sort((a, b) => b - a);
  }, [certsByYear]);

  const handlePrint = () => {
    const printContent = printRef.current;
    if (!printContent) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Certificate - ${printCert?.certificateNumber}</title>
        <style>
          @page { size: landscape; margin: 0.5in; }
          body { font-family: 'Georgia', 'Times New Roman', serif; margin: 0; padding: 0; }
          .certificate {
            border: 3px solid #1a365d;
            padding: 48px;
            text-align: center;
            max-width: 900px;
            margin: 0 auto;
            position: relative;
          }
          .certificate::before {
            content: '';
            position: absolute;
            top: 8px; left: 8px; right: 8px; bottom: 8px;
            border: 1px solid #2d5899;
            pointer-events: none;
          }
          .title { font-size: 32px; color: #1a365d; margin-bottom: 8px; font-weight: bold; letter-spacing: 2px; }
          .subtitle { font-size: 16px; color: #4a5568; margin-bottom: 32px; text-transform: uppercase; letter-spacing: 3px; }
          .presented { font-size: 14px; color: #718096; margin-bottom: 8px; }
          .name { font-size: 28px; font-weight: bold; color: #1a365d; margin-bottom: 24px; border-bottom: 2px solid #2d5899; display: inline-block; padding: 0 32px 4px; }
          .course-label { font-size: 14px; color: #718096; margin-bottom: 4px; }
          .course { font-size: 20px; color: #2d3748; margin-bottom: 8px; font-weight: 600; }
          .track { font-size: 14px; color: #4a5568; margin-bottom: 24px; }
          .org { font-size: 16px; color: #2d3748; margin-bottom: 24px; }
          .footer { display: flex; justify-content: space-between; margin-top: 40px; padding: 0 40px; }
          .footer-item { text-align: center; }
          .footer-label { font-size: 11px; color: #a0aec0; text-transform: uppercase; letter-spacing: 1px; }
          .footer-value { font-size: 13px; color: #4a5568; margin-top: 4px; }
          .logo { display: flex; align-items: center; justify-content: center; gap: 10px; margin-bottom: 16px; }
          .logo img { height: 40px; width: 40px; object-fit: contain; }
          .logo span { font-size: 18px; color: #1a365d; font-weight: bold; }
        </style>
      </head>
      <body>
        ${printContent.innerHTML}
        <script>window.onload = function() { window.print(); window.close(); }</script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-my-certificates-title">My Certificates</h1>
        <p className="text-muted-foreground">
          {certificates?.length || 0} certificate{certificates?.length !== 1 ? "s" : ""} earned
        </p>
      </div>

      {sortedYears.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-12 text-center">
            <Award className="mb-2 h-8 w-8 text-muted-foreground opacity-50" />
            <p className="text-sm text-muted-foreground">No certificates earned yet. Complete training modules to earn certificates.</p>
          </CardContent>
        </Card>
      ) : (
        sortedYears.map((year) => (
          <div key={year} className="space-y-3" data-testid={`section-year-${year}`}>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-muted-foreground" data-testid={`text-year-${year}`}>{year}</h3>
              <Badge variant="secondary" className="text-xs">{certsByYear[year].length}</Badge>
              <Separator className="flex-1" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {certsByYear[year].map((cert) => (
                <Card key={cert.id} data-testid={`card-certificate-${cert.id}`}>
                  <CardContent className="flex items-start gap-3 p-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10">
                      <Award className="h-4 w-4 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm truncate" data-testid={`text-cert-module-${cert.id}`}>
                        {cert.moduleName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge variant={cert.moduleTrack === "OSHA" ? "secondary" : "outline"} className="text-xs">
                          {cert.moduleTrack}
                        </Badge>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {new Date(cert.issuedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <p className="text-xs text-muted-foreground truncate" data-testid={`text-cert-number-${cert.id}`}>
                          {cert.certificateNumber}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPrintCert(cert)}
                          data-testid={`button-print-cert-${cert.id}`}
                        >
                          <Printer className="mr-1.5 h-3 w-3" />
                          Print
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))
      )}

      <Dialog open={!!printCert} onOpenChange={(open) => { if (!open) setPrintCert(null); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Certificate Preview</DialogTitle>
            <DialogDescription>Preview and print your certificate of completion.</DialogDescription>
          </DialogHeader>
          {printCert && (
            <>
              <div ref={printRef}>
                <div className="certificate" style={{ border: "3px solid #1a365d", padding: "48px", textAlign: "center", position: "relative" }}>
                  <div style={{ position: "absolute", top: 8, left: 8, right: 8, bottom: 8, border: "1px solid #2d5899", pointerEvents: "none" }} />
                  <div className="logo" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 16 }}>
                    <img src={logoDataUrl || logoImg} alt="Protocol4" style={{ height: 40, width: 40, objectFit: "contain" }} />
                    <span style={{ fontSize: 18, color: "#1a365d", fontWeight: "bold" }}>Protocol4 Compliance</span>
                  </div>
                  <div className="title" style={{ fontSize: 32, color: "#1a365d", marginBottom: 8, fontWeight: "bold", letterSpacing: 2 }}>
                    Certificate of Completion
                  </div>
                  <div className="subtitle" style={{ fontSize: 16, color: "#4a5568", marginBottom: 32, textTransform: "uppercase", letterSpacing: 3 }}>
                    {printCert.moduleTrack} Training
                  </div>
                  <div className="presented" style={{ fontSize: 14, color: "#718096", marginBottom: 8 }}>
                    This certifies that
                  </div>
                  <div className="name" style={{ fontSize: 28, fontWeight: "bold", color: "#1a365d", marginBottom: 24, borderBottom: "2px solid #2d5899", display: "inline-block", padding: "0 32px 4px" }}>
                    {printCert.userName}
                  </div>
                  <div className="course-label" style={{ fontSize: 14, color: "#718096", marginBottom: 4 }}>
                    has successfully completed the training course
                  </div>
                  <div className="course" style={{ fontSize: 20, color: "#2d3748", marginBottom: 8, fontWeight: 600 }}>
                    {printCert.moduleName}
                  </div>
                  <div className="org" style={{ fontSize: 16, color: "#2d3748", marginBottom: 24 }}>
                    {printCert.orgName}
                  </div>
                  <div className="footer" style={{ display: "flex", justifyContent: "space-between", marginTop: 40, padding: "0 40px" }}>
                    <div style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 11, color: "#a0aec0", textTransform: "uppercase", letterSpacing: 1 }}>Date Issued</div>
                      <div style={{ fontSize: 13, color: "#4a5568", marginTop: 4 }}>
                        {new Date(printCert.issuedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                      </div>
                    </div>
                    <div style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 11, color: "#a0aec0", textTransform: "uppercase", letterSpacing: 1 }}>Certificate Number</div>
                      <div style={{ fontSize: 13, color: "#4a5568", marginTop: 4 }}>{printCert.certificateNumber}</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setPrintCert(null)} data-testid="button-close-print">
                  Close
                </Button>
                <Button onClick={handlePrint} data-testid="button-confirm-print">
                  <Printer className="mr-2 h-4 w-4" />
                  Print Certificate
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
