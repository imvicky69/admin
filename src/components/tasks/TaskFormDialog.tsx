import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { TaskItem, TaskPriority, TaskCategory } from "@/types/task"
import type { LeadItem } from "@/types/lead"
import {
  Calendar,
  Building2,
  Check,
  Search,
  X,
  Sparkles,
  Tag,
  ChevronDown,
} from "lucide-react"
import { toast } from "sonner"

interface TaskFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  taskToEdit?: TaskItem | null
  leads: LeadItem[]
  onSave: (taskData: Partial<TaskItem> & { title: string }) => Promise<void>
  defaultLeadId?: string
}

const CATEGORIES: TaskCategory[] = [
  "Site Visit",
  "3D & Concept Design",
  "Material & Sample Selection",
  "Quotation & BOQ",
  "Client Review & Approval",
  "Procurement & Site Execution",
  "Handover & Snaglist",
  "General",
]

const PRIORITIES: { value: TaskPriority; label: string; badgeVariant: "warning" | "indigo" | "neutral" | "secondary" }[] = [
  { value: "urgent", label: "Urgent", badgeVariant: "warning" },
  { value: "high", label: "High", badgeVariant: "indigo" },
  { value: "normal", label: "Normal", badgeVariant: "neutral" },
  { value: "low", label: "Low", badgeVariant: "secondary" },
]

export function TaskFormDialog({
  open,
  onOpenChange,
  taskToEdit,
  leads,
  onSave,
  defaultLeadId,
}: TaskFormDialogProps) {
  const [title, setTitle] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [priority, setPriority] = React.useState<TaskPriority>("normal")
  const [category, setCategory] = React.useState<string>("Site Visit")
  const [dueDate, setDueDate] = React.useState("")
  const [client, setClient] = React.useState("")
  
  // Tagged Lead state
  const [selectedLeadId, setSelectedLeadId] = React.useState<string | undefined>(undefined)
  const [leadSearch, setLeadSearch] = React.useState("")
  const [isLeadDropdownOpen, setIsLeadDropdownOpen] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  // Sync state when editing or opening
  React.useEffect(() => {
    if (taskToEdit) {
      setTitle(taskToEdit.title || "")
      setDescription(taskToEdit.description || "")
      setPriority(taskToEdit.priority || "normal")
      setCategory(taskToEdit.category || "General")
      setDueDate(taskToEdit.dueDate || "")
      setClient(taskToEdit.client || "")
      setSelectedLeadId(taskToEdit.leadId)
    } else {
      setTitle("")
      setDescription("")
      setPriority("normal")
      setCategory("Site Visit")
      // default due date: tomorrow
      const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0]
      setDueDate(tomorrow)
      setClient("")
      setSelectedLeadId(defaultLeadId)
      if (defaultLeadId) {
        const found = leads.find((l) => l.id === defaultLeadId)
        if (found) {
          setClient(found.businessName || found.contactPerson)
        }
      }
    }
    setLeadSearch("")
    setIsLeadDropdownOpen(false)
  }, [taskToEdit, open, defaultLeadId, leads])

  const selectedLead = React.useMemo(() => {
    if (!selectedLeadId) return null
    return leads.find((l) => l.id === selectedLeadId) || null
  }, [selectedLeadId, leads])

  const filteredLeads = React.useMemo(() => {
    if (!leadSearch.trim()) return leads
    const q = leadSearch.toLowerCase()
    return leads.filter(
      (l) =>
        (l.contactPerson && l.contactPerson.toLowerCase().includes(q)) ||
        (l.businessName && l.businessName.toLowerCase().includes(q)) ||
        (l.status && l.status.toLowerCase().includes(q)) ||
        (l.serviceInterest && l.serviceInterest.toLowerCase().includes(q))
    )
  }, [leads, leadSearch])

  const handleSelectLead = (lead: LeadItem) => {
    setSelectedLeadId(lead.id)
    if (!client.trim() || client === "General Client") {
      setClient(lead.businessName || lead.contactPerson)
    }
    setIsLeadDropdownOpen(false)
    setLeadSearch("")
  }

  const handleClearLead = (e: React.MouseEvent) => {
    e.stopPropagation()
    setSelectedLeadId(undefined)
  }

  const handleQuickDate = (daysAhead: number) => {
    const d = new Date(Date.now() + daysAhead * 86400000)
    setDueDate(d.toISOString().split("T")[0])
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error("Please enter a task title")
      return
    }

    try {
      setSaving(true)
      let formattedDue = dueDate
      if (dueDate) {
        const todayStr = new Date().toISOString().split("T")[0]
        const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split("T")[0]
        if (dueDate === todayStr) formattedDue = "Today"
        else if (dueDate === tomorrowStr) formattedDue = "Tomorrow"
        else {
          try {
            const parsed = new Date(dueDate + "T00:00:00")
            formattedDue = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(parsed)
          } catch {
            formattedDue = dueDate
          }
        }
      }

      const taskPayload: Partial<TaskItem> & { title: string } = {
        title: title.trim(),
        description: description.trim(),
        priority,
        category,
        dueDate,
        dueFormatted: formattedDue,
        client: client.trim() || (selectedLead ? (selectedLead.businessName || selectedLead.contactPerson) : "General"),
        completed: taskToEdit ? taskToEdit.completed : false,
      }

      if (taskToEdit?.id) {
        taskPayload.id = taskToEdit.id
      }

      if (selectedLead) {
        taskPayload.leadId = selectedLead.id
        taskPayload.leadName = selectedLead.contactPerson
        taskPayload.leadCompany = selectedLead.businessName || selectedLead.contactPerson
        taskPayload.leadStage = selectedLead.status
        taskPayload.leadValue = selectedLead.estimatedValue
      } else {
        taskPayload.leadId = undefined
        taskPayload.leadName = undefined
        taskPayload.leadCompany = undefined
        taskPayload.leadStage = undefined
      }

      await onSave(taskPayload)
      toast.success(taskToEdit ? "Task updated successfully" : "New task created")
      onOpenChange(false)
    } catch (err: any) {
      toast.error(err?.message || "Failed to save task")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-lg" className="p-0 overflow-visible">
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[85vh]">
          {/* Header */}
          <DialogHeader className="px-5 pt-5 pb-3 border-b border-border/60">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold text-foreground">
                  {taskToEdit ? "Edit Task / Deliverable" : "Create New Task"}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Track project deliverables and optionally tag existing leads.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Form Content */}
          <div className="px-5 py-4 space-y-4 overflow-y-auto flex-1">
            {/* Title */}
            <div className="space-y-1.5">
              <Label htmlFor="task-title" className="text-xs font-medium text-foreground">
                Task Title <span className="text-destructive">*</span>
              </Label>
              <Input
                id="task-title"
                placeholder="e.g., Finalize 3D Render presentation, Conduct laser site measurement..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="text-xs h-9 bg-background focus-visible:ring-1"
                autoFocus
                required
              />
            </div>

            {/* Tag Existing Lead */}
            <div className="space-y-1.5 relative">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-primary" />
                  Tag Existing Lead / Client
                </Label>
                {selectedLead && (
                  <button
                    type="button"
                    onClick={handleClearLead}
                    className="text-[11px] text-muted-foreground hover:text-destructive flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <X className="h-3 w-3" />
                    Untag Lead
                  </button>
                )}
              </div>

              {selectedLead ? (
                /* Selected Lead Display Card */
                <div
                  onClick={() => setIsLeadDropdownOpen(!isLeadDropdownOpen)}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs font-semibold shrink-0">
                      {(selectedLead.contactPerson || selectedLead.businessName).charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {selectedLead.contactPerson}
                        </span>
                        {selectedLead.businessName && (
                          <span className="text-[11px] text-muted-foreground truncate">
                            • {selectedLead.businessName}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span className="px-1.5 py-0.2 rounded bg-background border text-[10px] font-medium text-foreground/80">
                          {selectedLead.status || "Lead"}
                        </span>
                        {selectedLead.serviceInterest && (
                          <span className="truncate">• {selectedLead.serviceInterest}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0 ml-2" />
                </div>
              ) : (
                /* Lead Picker Button */
                <button
                  type="button"
                  onClick={() => setIsLeadDropdownOpen(!isLeadDropdownOpen)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs rounded-md border border-input bg-background hover:bg-muted/40 text-muted-foreground transition-colors cursor-pointer text-left"
                >
                  <span className="flex items-center gap-2">
                    <Building2 className="h-3.5 w-3.5 text-muted-foreground/70" />
                    <span>Choose a lead to tag (Optional)...</span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              )}

              {/* Dropdown Menu */}
              {isLeadDropdownOpen && (
                <div className="absolute z-50 left-0 right-0 top-full mt-1 rounded-lg border border-border bg-popover shadow-xl overflow-hidden animate-in fade-in-50 zoom-in-98 duration-150">
                  <div className="p-2 border-b border-border/60 bg-muted/20">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                      <Input
                        placeholder="Search leads by name, project, stage..."
                        value={leadSearch}
                        onChange={(e) => setLeadSearch(e.target.value)}
                        className="pl-8 text-xs h-8 bg-background"
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="max-h-52 overflow-y-auto divide-y divide-border/40 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLeadId(undefined)
                        setIsLeadDropdownOpen(false)
                      }}
                      className="w-full text-left px-3 py-2 text-xs rounded-md hover:bg-muted/60 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <span className="text-muted-foreground italic">No lead tagged (Workspace general task)</span>
                      {!selectedLeadId && <Check className="h-3.5 w-3.5 text-primary" />}
                    </button>

                    {filteredLeads.length === 0 ? (
                      <div className="p-4 text-center text-xs text-muted-foreground">
                        No matching leads found.
                      </div>
                    ) : (
                      filteredLeads.map((lead) => (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => handleSelectLead(lead)}
                          className={`w-full text-left px-3 py-2 rounded-md hover:bg-muted/70 transition-colors flex items-center justify-between cursor-pointer ${
                            selectedLeadId === lead.id ? "bg-primary/10" : ""
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="text-xs font-medium text-foreground truncate flex items-center gap-1.5">
                              <span>{lead.contactPerson}</span>
                              {lead.businessName && (
                                <span className="text-muted-foreground font-normal">
                                  ({lead.businessName})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                              <span className="px-1.5 py-0.2 rounded bg-secondary text-secondary-foreground font-medium">
                                {lead.status}
                              </span>
                              {lead.serviceInterest && <span>{lead.serviceInterest}</span>}
                            </div>
                          </div>
                          {selectedLeadId === lead.id && (
                            <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Category & Priority Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Category */}
              <div className="space-y-1.5">
                <Label htmlFor="task-category" className="text-xs font-medium text-foreground">
                  Deliverable Category
                </Label>
                <select
                  id="task-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full text-xs h-9 px-2.5 rounded-md border border-input bg-background text-foreground shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Priority */}
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">Priority</Label>
                <div className="grid grid-cols-4 gap-1">
                  {PRIORITIES.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setPriority(p.value)}
                      className={`text-xs py-1.5 rounded-md border font-medium transition-all text-center cursor-pointer ${
                        priority === p.value
                          ? "bg-primary text-primary-foreground border-primary shadow-xs"
                          : "bg-background border-input text-muted-foreground hover:bg-muted/50"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Due Date & Quick Chips */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="task-due-date" className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  Target Due Date
                </Label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleQuickDate(0)}
                    className="text-[10px] px-1.5 py-0.5 rounded border border-border bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDate(1)}
                    className="text-[10px] px-1.5 py-0.5 rounded border border-border bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  >
                    Tomorrow
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDate(3)}
                    className="text-[10px] px-1.5 py-0.5 rounded border border-border bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  >
                    +3 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDate(7)}
                    className="text-[10px] px-1.5 py-0.5 rounded border border-border bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  >
                    +1 Wk
                  </button>
                </div>
              </div>
              <Input
                id="task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="text-xs h-9 bg-background cursor-pointer"
              />
            </div>

            {/* Description / Deliverable Checklist */}
            <div className="space-y-1.5">
              <Label htmlFor="task-description" className="text-xs font-medium text-foreground">
                Notes & Specifications (Optional)
              </Label>
              <Textarea
                id="task-description"
                placeholder="Include client notes, material specifics, dimensions, or vendor contacts..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="text-xs bg-background resize-none focus-visible:ring-1"
              />
            </div>
          </div>

          {/* Footer */}
          <DialogFooter className="px-5 py-3 border-t border-border/60 bg-muted/10 flex items-center justify-between sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="xs"
              disabled={saving || !title.trim()}
              className="gap-1.5 cursor-pointer shadow-xs"
            >
              {saving ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>{taskToEdit ? "Update Deliverable" : "Save Task"}</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
