export type TaskPriority = "urgent" | "high" | "normal" | "low"

export type TaskCategory = 
  | "Site Visit"
  | "3D & Concept Design"
  | "Material & Sample Selection"
  | "Quotation & BOQ"
  | "Client Review & Approval"
  | "Procurement & Site Execution"
  | "Handover & Snaglist"
  | "General"

export interface TaskItem {
  id: string
  title: string
  description?: string
  completed: boolean
  priority: TaskPriority
  dueDate?: string // Format: YYYY-MM-DD
  dueTime?: string // Format: HH:mm
  dueFormatted?: string // e.g., "Today, 5:00 PM", "Tomorrow", "Oct 15"
  
  // Tagged Lead Reference
  leadId?: string // Document ID of the lead in workspaces/{workspaceId}/leads
  leadName?: string // Cached contact/lead name
  leadCompany?: string // Cached project/company name
  leadStage?: string // Current stage of lead e.g. "Site Survey & Measurement"
  leadValue?: number // Deal/project value
  
  // Direct client label fallback
  client?: string
  category?: TaskCategory | string
  
  createdAt?: any
  updatedAt?: any
  completedAt?: any
}

export interface TaskFilterOptions {
  status: "all" | "pending" | "completed"
  priority?: "all" | TaskPriority
  category?: "all" | string
  leadId?: "all" | string
  searchQuery?: string
}
