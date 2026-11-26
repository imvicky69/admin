import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/PageContainer";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Copy,
  FlaskConical,
  Mail,
  Plus,
  Search,
  Smartphone,
  Trash2,
  XCircle,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import {
  subscribeToTesterRequests,
  approveTesterRequest,
  updateTesterStatus,
  addTesterRequest,
  deleteTesterRequest,
} from "@/data/testersService";
import {
  TESTABLE_APP_OPTIONS,
  type TesterRequestItem,
  type TesterStatus,
} from "@/types/tester";

function formatTimestamp(ts: unknown): string {
  if (!ts) return "—";
  try {
    const date =
      typeof (ts as { toDate?: () => Date }).toDate === "function"
        ? (ts as { toDate: () => Date }).toDate()
        : new Date(ts as string | number);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export default function Testers() {
  const [testers, setTesters] = React.useState<TesterRequestItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"all" | TesterStatus>("all");
  const [appFilter, setAppFilter] = React.useState<string>("all");

  // Approve dialog state
  const [approveTarget, setApproveTarget] = React.useState<TesterRequestItem | null>(null);
  const [approveOptInUrl, setApproveOptInUrl] = React.useState("");
  const [approveNotes, setApproveNotes] = React.useState("");
  const [isApproving, setIsApproving] = React.useState(false);

  // Add tester dialog state
  const [addOpen, setAddOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newAppId, setNewAppId] = React.useState<string>("wallpapers");
  const [newDevice, setNewDevice] = React.useState("");
  const [isAdding, setIsAdding] = React.useState(false);

  React.useEffect(() => {
    const unsub = subscribeToTesterRequests(
      (items) => {
        setTesters(items);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        toast.error(`Firestore error: ${err.message}`);
      }
    );
    return () => unsub();
  }, []);

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return testers.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (appFilter !== "all" && t.appId !== appFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.appName.toLowerCase().includes(q) ||
        (t.device || "").toLowerCase().includes(q)
      );
    });
  }, [testers, searchQuery, statusFilter, appFilter]);

  const counts = React.useMemo(() => {
    const pending = testers.filter((t) => t.status === "pending").length;
    const approved = testers.filter((t) => t.status === "approved").length;
    const emailsSent = testers.reduce((acc, t) => acc + (t.emailSentCount || 0), 0);
    return { total: testers.length, pending, approved, emailsSent };
  }, [testers]);

  const openApproveDialog = (item: TesterRequestItem) => {
    const appMeta = TESTABLE_APP_OPTIONS.find((a) => a.id === item.appId);
    setApproveTarget(item);
    setApproveOptInUrl(item.optInUrl || appMeta?.defaultOptInUrl || "");
    setApproveNotes(item.notes || "");
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setIsApproving(true);
    try {
      await approveTesterRequest(approveTarget.id, approveOptInUrl, approveNotes);
      toast.success(
        `Approved ${approveTarget.name} — approval email event triggered for ${approveTarget.email}`
      );
      setApproveTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve tester");
    } finally {
      setIsApproving(false);
    }
  };

  const handleStatusChange = async (item: TesterRequestItem, nextStatus: TesterStatus) => {
    try {
      await updateTesterStatus(item.id, nextStatus);
      toast.success(`${item.name} marked as ${nextStatus}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleDelete = async (item: TesterRequestItem) => {
    try {
      await deleteTesterRequest(item.id);
      toast.success(`Removed ${item.email}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete request");
    }
  };

  const handleCopyEmail = (email: string) => {
    navigator.clipboard?.writeText(email);
    toast.success(`Copied ${email}`);
  };

  const handleCopyAllFilteredEmails = () => {
    const emails = filtered.map((t) => t.email).filter(Boolean);
    if (emails.length === 0) {
      toast.info("No emails in current filter");
      return;
    }
    navigator.clipboard?.writeText(emails.join(", "));
    toast.success(`Copied ${emails.length} email(s) for Play Console`);
  };

  const handleAddTester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    setIsAdding(true);
    try {
      await addTesterRequest({
        name: newName,
        email: newEmail,
        appId: newAppId,
        device: newDevice,
      });
      toast.success(`Added ${newEmail.trim()} — confirmation mail event triggered`);
      setNewName("");
      setNewEmail("");
      setNewDevice("");
      setAddOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add tester");
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Closed Testers"
        description="Manage Google Play closed-testing requests, approve testers, and track automated Zoho Mail events."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCopyAllFilteredEmails}>
              <Copy className="w-4 h-4 mr-1.5" />
              Copy Emails ({filtered.length})
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              Add Tester
            </Button>
          </div>
        }
      />

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Total Requests</p>
              <p className="text-2xl font-bold mt-1">{counts.total}</p>
            </div>
            <FlaskConical className="w-5 h-5 text-muted-foreground" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Pending Approval</p>
              <p className="text-2xl font-bold mt-1 text-amber-600">{counts.pending}</p>
            </div>
            <Clock className="w-5 h-5 text-amber-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Approved</p>
              <p className="text-2xl font-bold mt-1 text-emerald-600">{counts.approved}</p>
            </div>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Emails Sent</p>
              <p className="text-2xl font-bold mt-1 text-indigo-600">{counts.emailsSent}</p>
            </div>
            <Mail className="w-5 h-5 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search name, Play email, app, or device..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={appFilter}
              onChange={(e) => setAppFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
            >
              <option value="all">All Apps</option>
              {TESTABLE_APP_OPTIONS.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-lg border p-0.5 bg-muted/40">
              {(["all", "pending", "approved", "rejected"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                    statusFilter === st
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Requests List */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Loading closed testing requests from Firestore (`xweet-in`)...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              No closed testing requests match your filters.
            </div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="border-b bg-muted/30 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Tester</th>
                  <th className="px-4 py-3 font-medium">App &amp; Device</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Mail Event</th>
                  <th className="px-4 py-3 font-medium">Requested</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-foreground">{item.name}</div>
                      <button
                        type="button"
                        onClick={() => handleCopyEmail(item.email)}
                        className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1 cursor-pointer mt-0.5"
                        title="Click to copy email"
                      >
                        <span>{item.email}</span>
                        <Copy className="w-3 h-3" />
                      </button>
                    </td>

                    <td className="px-4 py-3.5">
                      <Badge variant="outline" className="font-medium">
                        {item.appName}
                      </Badge>
                      {item.device && (
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                          <Smartphone className="w-3 h-3" />
                          <span>{item.device}</span>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      {item.status === "approved" ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">
                          Approved
                        </Badge>
                      ) : item.status === "rejected" ? (
                        <Badge className="bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30">
                          Rejected
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30">
                          Pending
                        </Badge>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs">
                      {item.emailError ? (
                        <span className="inline-flex items-center gap-1 text-red-600">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Error</span>
                        </span>
                      ) : item.lastEmailType ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <Mail className="w-3.5 h-3.5" />
                            <span>{item.lastEmailType}</span>
                          </span>
                          <div className="text-[11px] text-muted-foreground">
                            {formatTimestamp(item.lastEmailSentAt)} · {item.emailSentCount || 1}x
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Queued / Not sent</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs text-muted-foreground">
                      {formatTimestamp(item.createdAt)}
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {item.status !== "approved" && (
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => openApproveDialog(item)}
                            className="h-8 px-2.5 text-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            Approve
                          </Button>
                        )}
                        {item.status !== "rejected" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStatusChange(item, "rejected")}
                            className="h-8 px-2 text-xs"
                            title="Reject request"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDelete(item)}
                          className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                          title="Delete request"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Approve & Send Email Modal */}
      <Dialog open={Boolean(approveTarget)} onOpenChange={(open) => !open && setApproveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Tester &amp; Send Opt-In Email</DialogTitle>
            <DialogDescription>
              Approving <strong>{approveTarget?.name}</strong> ({approveTarget?.email}) sets{" "}
              <code>status = &quot;approved&quot;</code> in Firestore, which automatically triggers{" "}
              <code>onTesterRequestUpdated</code> to send the Play Store invite email via Zoho SMTP.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmApprove} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="optInUrl">Play Store Direct Download Link</Label>
              <div className="flex gap-2">
                <Input
                  id="optInUrl"
                  value={approveOptInUrl}
                  onChange={(e) => setApproveOptInUrl(e.target.value)}
                  placeholder="https://play.google.com/store/apps/details?id=in.xweet.wallpapers"
                />
                {approveOptInUrl && (
                  <a
                    href={approveOptInUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center px-3 rounded-md border hover:bg-muted"
                    title="Open link"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="approveNotes">Internal Notes (Optional)</Label>
              <Input
                id="approveNotes"
                value={approveNotes}
                onChange={(e) => setApproveNotes(e.target.value)}
                placeholder="e.g. Added to Play Console closed track batch #2"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setApproveTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isApproving}>
                <Mail className="w-4 h-4 mr-1.5" />
                {isApproving ? "Approving..." : "Approve & Send Email"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Tester Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Closed Tester Manually</DialogTitle>
            <DialogDescription>
              Creates a document in <code>closed_testing_requests</code> and triggers the
              confirmation email.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddTester} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="newAppId">App</Label>
              <select
                id="newAppId"
                value={newAppId}
                onChange={(e) => setNewAppId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                {TESTABLE_APP_OPTIONS.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="newName">Name</Label>
              <Input
                id="newName"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Tester name"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="newEmail">Google Play Email</Label>
              <Input
                id="newEmail"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="tester@gmail.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="newDevice">Android Device (Optional)</Label>
              <Input
                id="newDevice"
                value={newDevice}
                onChange={(e) => setNewDevice(e.target.value)}
                placeholder="Pixel 8 · Android 14"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isAdding}>
                {isAdding ? "Adding..." : "Add Tester"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
