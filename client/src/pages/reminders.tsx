import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Bell, AlertTriangle, Clock } from "lucide-react";

interface ReminderItem {
  id: string;
  userName: string;
  moduleTitle: string;
  track: string;
  dueDate: string;
  status: "UPCOMING" | "OVERDUE";
  daysUntilDue: number;
}

interface RemindersData {
  upcoming: ReminderItem[];
  overdue: ReminderItem[];
}

export default function RemindersPage() {
  const { data, isLoading } = useQuery<RemindersData>({ queryKey: ["/api/reminders"] });

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!data) return null;

  const ReminderTable = ({ items, type }: { items: ReminderItem[]; type: "upcoming" | "overdue" }) => (
    <Card>
      <CardHeader className="flex flex-row items-center gap-2 pb-2">
        {type === "overdue" ? (
          <AlertTriangle className="h-5 w-5 text-red-500" />
        ) : (
          <Clock className="h-5 w-5 text-yellow-500" />
        )}
        <div>
          <h3 className="font-semibold">{type === "overdue" ? "Overdue" : "Upcoming"} ({items.length})</h3>
          <p className="text-sm text-muted-foreground">
            {type === "overdue" ? "Training past due date" : "Training due within 7 days"}
          </p>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Staff Member</TableHead>
              <TableHead>Module</TableHead>
              <TableHead>Track</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id} data-testid={`row-reminder-${item.id}`}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Avatar className="h-7 w-7">
                      <AvatarFallback className="text-xs bg-primary/10 text-primary">
                        {item.userName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm">{item.userName}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm">{item.moduleTitle}</TableCell>
                <TableCell><Badge variant="secondary" className="text-xs">{item.track}</Badge></TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {new Date(item.dueDate).toLocaleDateString()}
                </TableCell>
                <TableCell>
                  {type === "overdue" ? (
                    <Badge variant="destructive">
                      {Math.abs(item.daysUntilDue)} days overdue
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      {item.daysUntilDue} days left
                    </Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  {type === "overdue" ? "No overdue items" : "No upcoming deadlines"}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="text-reminders-title">Reminders</h1>
        <p className="text-muted-foreground">Upcoming deadlines and overdue training</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center gap-4 p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10">
              <AlertTriangle className="h-6 w-6 text-red-500" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-overdue-count">{data.overdue.length}</p>
              <p className="text-sm text-muted-foreground">Overdue Items</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-yellow-500/10">
              <Clock className="h-6 w-6 text-yellow-500" />
            </div>
            <div>
              <p className="text-2xl font-bold" data-testid="text-upcoming-count">{data.upcoming.length}</p>
              <p className="text-sm text-muted-foreground">Due Within 7 Days</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <ReminderTable items={data.overdue} type="overdue" />
      <ReminderTable items={data.upcoming} type="upcoming" />
    </div>
  );
}
