import * as React from "react"
import { PageContainer, PageHeader } from "@/components/layout/PageContainer"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Plus,
  CheckCircle2,
  Circle,
  Calendar,
  Trash2,
  Edit2,
  Search,
  Tag,
  Building2,
  Clock,
  CheckSquare,
  AlertTriangle,
} from "lucide-react"
import { useWorkspace } from "@/context/WorkspaceContext"
import { auth } from "@/lib/firebase"
import {
  subscribeToTasks,
  saveTask,
  deleteTask,
  toggleTaskComplete,
  seedInitialWorkspaceTasks,
} from "@/data/tasksService"
import { subscribeToLeads } from "@/data/leadsService"
import { TaskFormDialog } from "@/components/tasks/TaskFormDialog"
import type { TaskItem } from "@/types/task"
import type { LeadItem } from "@/types/lead"
import { toast } from "sonner"

export default function Tasks() {
  const { workspaceId: activeWorkspaceId } = useWorkspace()
  const currentUid = auth.currentUser?.uid
  const workspaceId = currentUid || activeWorkspaceId || "shared"

  const [tasks, setTasks] = React.useState<TaskItem[]>([])
  const [leads, setLeads] = React.useState<LeadItem[]>([])
  const [loading, setLoading] = React.useState(true)

  // Filters & Search
  const [searchQuery, setSearchQuery] = React.useState("")
  const [filter, setFilter] = React.useState<"all" | "pending" | "completed">("all")
  const [selectedLeadFilter, setSelectedLeadFilter] = React.useState<string>("all")
  const [selectedCategoryFilter, setSelectedCategoryFilter] = React.useState<string>("all")
  const [selectedPriorityFilter, setSelectedPriorityFilter] = React.useState<string>("all")

  // Quick Add State
  const [quickTitle, setQuickTitle] = React.useState("")
  const [quickLeadId, setQuickLeadId] = React.useState<string>("")
  const [isQuickAdding, setIsQuickAdding] = React.useState(false)

  // Modal State
  const [isDialogOpen, setIsDialogOpen] = React.useState(false)
  const [taskToEdit, setTaskToEdit] = React.useState<TaskItem | null>(null)

  // 1. Subscribe to Firestore Tasks
  React.useEffect(() => {
    if (!workspaceId) return
    setLoading(true)
    const unsubscribeTasks = subscribeToTasks(workspaceId, (fetchedTasks) => {
      setTasks(fetchedTasks)
      setLoading(false)
    })
    return () => unsubscribeTasks()
  }, [workspaceId])

  // 2. Subscribe to Firestore Leads (to support tagging and filtering)
  React.useEffect(() => {
    if (!workspaceId) return
    const unsubscribeLeads = subscribeToLeads(workspaceId, (fetchedLeads) => {
      setLeads(fetchedLeads)
    })
    return () => unsubscribeLeads()
  }, [workspaceId])

  // 3. Seed starter tasks if completely empty
  React.useEffect(() => {
    if (!loading && tasks.length === 0 && workspaceId && workspaceId !== "shared") {
      seedInitialWorkspaceTasks(workspaceId, leads)
    }
  }, [loading, tasks.length, workspaceId, leads])

  // Handlers
  const handleToggleTask = async (task: TaskItem) => {
    try {
      await toggleTaskComplete(workspaceId, task)
    } catch {
      toast.error("Failed to update task state")
    }
  }

  const handleDeleteTask = async (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await deleteTask(workspaceId, taskId)
      toast.success("Task deleted")
    } catch {
      toast.error("Failed to delete task")
    }
  }

  const handleOpenEdit = (task: TaskItem) => {
    setTaskToEdit(task)
    setIsDialogOpen(true)
  }

  const handleOpenNew = () => {
    setTaskToEdit(null)
    setIsDialogOpen(true)
  }

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickTitle.trim()) return

    try {
      setIsQuickAdding(true)
      const taggedLead = leads.find((l) => l.id === quickLeadId)
      const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0]

      const newTask: Partial<TaskItem> & { title: string } = {
        title: quickTitle.trim(),
        completed: false,
        priority: "normal",
        category: "Site Visit",
        dueDate: tomorrow,
        dueFormatted: "Tomorrow",
        client: taggedLead ? (taggedLead.businessName || taggedLead.contactPerson) : "General Deliverable",
      }

      if (taggedLead) {
        newTask.leadId = taggedLead.id
        newTask.leadName = taggedLead.contactPerson
        newTask.leadCompany = taggedLead.businessName || taggedLead.contactPerson
        newTask.leadStage = taggedLead.status
        newTask.leadValue = taggedLead.estimatedValue
      }

      await saveTask(workspaceId, newTask)
      setQuickTitle("")
      setQuickLeadId("")
      toast.success("Task added")
    } catch {
      toast.error("Failed to add task")
    } finally {
      setIsQuickAdding(false)
    }
  }

  const handleSaveModal = async (taskData: Partial<TaskItem> & { title: string }) => {
    await saveTask(workspaceId, taskData)
  }

  // Metrics
  const pendingCount = tasks.filter((t) => !t.completed).length
  const completedCount = tasks.length - pendingCount
  const urgentCount = tasks.filter((t) => !t.completed && t.priority === "urgent").length

  // Unique categories in existing tasks
  const uniqueCategories = React.useMemo(() => {
    const set = new Set<string>()
    tasks.forEach((t) => {
      if (t.category) set.add(t.category)
    })
    return Array.from(set)
  }, [tasks])

  // Filtered Tasks
  const filteredTasks = React.useMemo(() => {
    return tasks.filter((t) => {
      // 1. Status Filter
      if (filter === "pending" && t.completed) return false
      if (filter === "completed" && !t.completed) return false

      // 2. Lead Filter
      if (selectedLeadFilter === "untagged" && t.leadId) return false
      if (selectedLeadFilter !== "all" && selectedLeadFilter !== "untagged" && t.leadId !== selectedLeadFilter) {
        return false
      }

      // 3. Category Filter
      if (selectedCategoryFilter !== "all" && t.category !== selectedCategoryFilter) {
        return false
      }

      // 4. Priority Filter
      if (selectedPriorityFilter !== "all" && t.priority !== selectedPriorityFilter) {
        return false
      }

      // 5. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchesTitle = t.title.toLowerCase().includes(q)
        const matchesDesc = (t.description || "").toLowerCase().includes(q)
        const matchesClient = (t.client || "").toLowerCase().includes(q)
        const matchesLead = (t.leadName || "").toLowerCase().includes(q) || (t.leadCompany || "").toLowerCase().includes(q)
        if (!matchesTitle && !matchesDesc && !matchesClient && !matchesLead) return false
      }

      return true
    })
  }, [tasks, filter, selectedLeadFilter, selectedCategoryFilter, selectedPriorityFilter, searchQuery])

  return (
    <PageContainer>
      <PageHeader
        title="Tasks & Deliverables"
        description="Project milestones, client approvals, site visits, and design deliverables synced to your workspace."
        badge={
          <div className="flex items-center gap-1.5">
            <Badge variant="indigo" size="sm">
              {pendingCount} Pending
            </Badge>
            {urgentCount > 0 && (
              <Badge variant="warning" size="sm" className="gap-1 animate-pulse">
                <AlertTriangle className="h-3 w-3" />
                {urgentCount} Urgent
              </Badge>
            )}
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              onClick={handleOpenNew}
              className="gap-1.5 cursor-pointer shadow-xs font-medium text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Task</span>
            </Button>
          </div>
        }
      />

      {/* Top Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="p-3 bg-gradient-to-br from-card to-card/60">
          <div className="flex items-center justify-between text-muted-foreground text-xs mb-1">
            <span>Total Tasks</span>
            <CheckSquare className="h-3.5 w-3.5" />
          </div>
          <div className="text-xl font-bold text-foreground font-mono">{tasks.length}</div>
        </Card>

        <Card className="p-3 bg-gradient-to-br from-card to-card/60">
          <div className="flex items-center justify-between text-muted-foreground text-xs mb-1">
            <span>Pending</span>
            <Clock className="h-3.5 w-3.5 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono">
            {pendingCount}
          </div>
        </Card>

        <Card className="p-3 bg-gradient-to-br from-card to-card/60">
          <div className="flex items-center justify-between text-muted-foreground text-xs mb-1">
            <span>Completed</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
            {completedCount}
          </div>
        </Card>

        <Card className="p-3 bg-gradient-to-br from-card to-card/60">
          <div className="flex items-center justify-between text-muted-foreground text-xs mb-1">
            <span>Tagged to Leads</span>
            <Tag className="h-3.5 w-3.5 text-primary" />
          </div>
          <div className="text-xl font-bold text-primary font-mono">
            {tasks.filter((t) => Boolean(t.leadId)).length}
          </div>
        </Card>
      </div>

      {/* Quick Add Bar with Lead Tagging */}
      <Card className="border-primary/20 shadow-xs">
        <CardContent className="p-2 sm:p-3">
          <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex-1 flex items-center gap-2 min-w-0">
              <Input
                placeholder="Quick add deliverable... (e.g. Schedule false ceiling site check) • Press Enter"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                className="h-8 border-none bg-transparent shadow-none text-xs focus-visible:ring-0 placeholder:text-muted-foreground"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto pb-1 sm:pb-0">
              {/* Quick Lead Tagging Select */}
              <select
                value={quickLeadId}
                onChange={(e) => setQuickLeadId(e.target.value)}
                className="h-7 text-[11px] rounded-md border border-input bg-background px-2 text-muted-foreground focus:text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[150px] sm:max-w-[180px] truncate"
              >
                <option value="">Tag Lead (Optional)...</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.contactPerson} {l.businessName ? `(${l.businessName})` : ""}
                  </option>
                ))}
              </select>

              <Button
                type="submit"
                size="xs"
                disabled={!quickTitle.trim() || isQuickAdding}
                className="gap-1 text-xs shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleOpenNew}
                className="text-[11px] h-7 px-2 shrink-0 cursor-pointer"
                title="Open detailed task form"
              >
                Detailed Form...
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        {/* Status Switcher */}
        <div className="flex items-center gap-1 p-0.5 bg-muted/60 rounded-lg border border-border/60 shrink-0">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
              filter === "all"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            All ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
              filter === "pending"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Pending ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("completed")}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
              filter === "completed"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Completed ({completedCount})
          </button>
        </div>

        {/* Search & Tag Filter Dropdowns */}
        <div className="flex flex-wrap items-center gap-2 flex-1 md:justify-end">
          {/* Search Box */}
          <div className="relative min-w-[160px] flex-1 max-w-xs">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2 text-muted-foreground" />
            <Input
              placeholder="Search deliverables, leads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-7 pl-8 text-xs bg-card"
            />
          </div>

          {/* Lead Tag Filter */}
          <select
            value={selectedLeadFilter}
            onChange={(e) => setSelectedLeadFilter(e.target.value)}
            className="h-7 text-xs rounded-md border border-input bg-card px-2 text-muted-foreground focus:text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[160px] truncate"
          >
            <option value="all">All Tagged Leads</option>
            <option value="untagged">Untagged Only</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.contactPerson} {l.businessName ? `(${l.businessName})` : ""}
              </option>
            ))}
          </select>

          {/* Category Filter */}
          {uniqueCategories.length > 0 && (
            <select
              value={selectedCategoryFilter}
              onChange={(e) => setSelectedCategoryFilter(e.target.value)}
              className="h-7 text-xs rounded-md border border-input bg-card px-2 text-muted-foreground focus:text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[140px] truncate"
            >
              <option value="all">All Categories</option>
              {uniqueCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}

          {/* Priority Filter */}
          <select
            value={selectedPriorityFilter}
            onChange={(e) => setSelectedPriorityFilter(e.target.value)}
            className="h-7 text-xs rounded-md border border-input bg-card px-2 text-muted-foreground focus:text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {/* Task List */}
      <Card>
        <CardContent className="p-0">
          <div className="divide-y divide-border/60">
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span>Loading workspace tasks from Firestore...</span>
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground mb-1">
                  <CheckSquare className="h-5 w-5" />
                </div>
                <div className="text-sm font-medium text-foreground">No deliverables found</div>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  {searchQuery || selectedLeadFilter !== "all" || selectedCategoryFilter !== "all"
                    ? "Try adjusting your search or active filters to view other tasks."
                    : "Create project deliverables, site inspection tasks, or client approvals to stay organized."}
                </p>
                <div className="pt-2">
                  <Button size="xs" onClick={handleOpenNew} className="gap-1.5 cursor-pointer text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create Deliverable</span>
                  </Button>
                </div>
              </div>
            ) : (
              filteredTasks.map((task) => {
                const isUrgent = task.priority === "urgent"
                const isHigh = task.priority === "high"

                return (
                  <div
                    key={task.id}
                    onClick={() => handleOpenEdit(task)}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3 sm:px-4 sm:py-3 hover:bg-muted/30 transition-colors group cursor-pointer gap-2"
                  >
                    {/* Left: Checkbox & Info */}
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleToggleTask(task)
                        }}
                        className="shrink-0 mt-0.5 sm:mt-0 text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                        aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                      >
                        {task.completed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 fill-emerald-500/10" />
                        ) : (
                          <Circle
                            className={`h-4 w-4 ${
                              isUrgent ? "text-amber-500 hover:text-amber-600" : "hover:text-primary"
                            }`}
                          />
                        )}
                      </button>

                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className={`text-xs font-medium ${
                              task.completed
                                ? "line-through text-muted-foreground"
                                : "text-foreground"
                            }`}
                          >
                            {task.title}
                          </p>

                          {/* Tagged Lead Badge */}
                          {task.leadId && (
                            <span
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedLeadFilter(task.leadId || "all")
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors"
                              title={`Filter tasks for lead: ${task.leadName}`}
                            >
                              <Tag className="h-2.5 w-2.5" />
                              <span className="truncate max-w-[120px]">
                                {task.leadName}
                              </span>
                              {task.leadStage && (
                                <span className="opacity-70 font-normal">
                                  ({task.leadStage})
                                </span>
                              )}
                            </span>
                          )}

                          {/* Category Badge */}
                          {task.category && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-secondary text-secondary-foreground">
                              {task.category}
                            </span>
                          )}
                        </div>

                        {/* Description Preview if any */}
                        {task.description && (
                          <p className="text-[11px] text-muted-foreground/80 line-clamp-1">
                            {task.description}
                          </p>
                        )}

                        {/* Metadata row */}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          {task.client && !task.leadId && (
                            <>
                              <span className="truncate flex items-center gap-1">
                                <Building2 className="h-3 w-3" />
                                {task.client}
                              </span>
                              <span>•</span>
                            </>
                          )}
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {task.dueFormatted || task.dueDate || "No due date"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Priority Badge and Action Buttons */}
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-1 sm:pt-0 border-t border-border/40 sm:border-0">
                      <div className="flex items-center gap-1.5">
                        {isUrgent && (
                          <Badge variant="warning" size="sm">
                            Urgent
                          </Badge>
                        )}
                        {isHigh && (
                          <Badge variant="indigo" size="sm">
                            High
                          </Badge>
                        )}
                        {task.priority === "normal" && (
                          <Badge variant="neutral" size="sm">
                            Normal
                          </Badge>
                        )}
                        {task.priority === "low" && (
                          <Badge variant="secondary" size="sm">
                            Low
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEdit(task)
                          }}
                          className="text-muted-foreground/60 hover:text-foreground cursor-pointer"
                          title="Edit deliverable"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={(e) => handleDeleteTask(task.id, e)}
                          className="text-muted-foreground/60 hover:text-destructive transition-colors cursor-pointer"
                          title="Delete deliverable"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* Task Creation & Edit Modal */}
      <TaskFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        taskToEdit={taskToEdit}
        leads={leads}
        onSave={handleSaveModal}
      />
    </PageContainer>
  )
}
