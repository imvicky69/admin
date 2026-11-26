import { db } from "@/lib/firebase"
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  getDocs,
  limit,
} from "firebase/firestore"
import type { TaskItem } from "@/types/task"
import type { LeadItem } from "@/types/lead"

export const getTasksCollectionRef = (workspaceId: string) => 
  collection(db, "workspaces", workspaceId, "tasks")

export const subscribeToTasks = (
  workspaceId: string,
  callback: (tasks: TaskItem[]) => void
) => {
  if (!workspaceId) {
    callback([])
    return () => {}
  }

  const q = query(getTasksCollectionRef(workspaceId), orderBy("createdAt", "desc"))

  return onSnapshot(
    q,
    (snapshot) => {
      const tasks: TaskItem[] = []
      snapshot.forEach((docSnap) => {
        const data = docSnap.data()
        tasks.push({
          id: docSnap.id,
          ...data,
        } as TaskItem)
      })
      callback(tasks)
    },
    (error) => {
      console.warn(`Firestore subscribeToTasks notice (${workspaceId}):`, error.message)
      // Fallback: try querying without orderBy in case of indexing delay
      const fallbackQuery = query(getTasksCollectionRef(workspaceId))
      onSnapshot(fallbackQuery, (snapshot) => {
        const tasks: TaskItem[] = []
        snapshot.forEach((docSnap) => {
          tasks.push({ id: docSnap.id, ...docSnap.data() } as TaskItem)
        })
        tasks.sort((a, b) => {
          const aTime = a.createdAt?.seconds || 0
          const bTime = b.createdAt?.seconds || 0
          return bTime - aTime
        })
        callback(tasks)
      })
    }
  )
}

export const saveTask = async (
  workspaceId: string,
  task: Partial<TaskItem> & { title: string }
) => {
  if (!workspaceId) throw new Error("Workspace ID is required to save task")
  const taskId = task.id || `task-${Date.now()}`
  const docRef = doc(getTasksCollectionRef(workspaceId), taskId)

  const payload: Record<string, any> = {
    ...task,
    id: taskId,
    completed: Boolean(task.completed),
    priority: task.priority || "normal",
    updatedAt: serverTimestamp(),
  }

  if (!task.createdAt) {
    payload.createdAt = serverTimestamp()
  }

  // Remove undefined values to prevent Firestore rejection
  const sanitized = Object.fromEntries(
    Object.entries(payload).filter(([_, v]) => v !== undefined)
  )

  await setDoc(docRef, sanitized, { merge: true })
  return taskId
}

export const deleteTask = async (workspaceId: string, taskId: string) => {
  if (!workspaceId || !taskId) return
  const docRef = doc(getTasksCollectionRef(workspaceId), taskId)
  await deleteDoc(docRef)
}

export const toggleTaskComplete = async (
  workspaceId: string,
  task: TaskItem
) => {
  if (!workspaceId || !task.id) return
  const docRef = doc(getTasksCollectionRef(workspaceId), task.id)
  const willBeCompleted = !task.completed
  await setDoc(
    docRef,
    {
      completed: willBeCompleted,
      completedAt: willBeCompleted ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  )
}

/**
 * Seed initial sample tasks tailored to the workspace (e.g. Interior Design)
 * if the user has 0 tasks. Tags available leads where relevant.
 */
export const seedInitialWorkspaceTasks = async (
  workspaceId: string,
  leads: LeadItem[] = []
) => {
  if (!workspaceId) return
  try {
    const existingSnap = await getDocs(query(getTasksCollectionRef(workspaceId), limit(1)))
    if (!existingSnap.empty) {
      // Already has tasks, don't overwrite
      return
    }

    const firstLead = leads[0]
    const secondLead = leads[1] || leads[0]

    const initialTasks: Partial<TaskItem>[] = [
      {
        title: "Site survey & laser measurements for floor plan drafting",
        description: "Conduct precision laser measurement of all rooms, window sills, and ceiling heights. Note plumbing & electrical mains.",
        completed: false,
        priority: "urgent",
        dueDate: new Date(Date.now() + 86400000).toISOString().split("T")[0],
        dueFormatted: "Tomorrow, 11:00 AM",
        category: "Site Visit",
        client: firstLead ? (firstLead.businessName || firstLead.contactPerson) : "Prestige Villa Project",
        leadId: firstLead?.id,
        leadName: firstLead?.contactPerson,
        leadCompany: firstLead?.businessName,
        leadStage: firstLead?.status || "Site Survey & Measurement",
      },
      {
        title: "Finalize photorealistic 3D renders & material moodboard",
        description: "Review Italian marble finishes, veneer acoustic wall cladding, and warm ambient profile lighting with the design principal.",
        completed: false,
        priority: "high",
        dueDate: new Date(Date.now() + 2 * 86400000).toISOString().split("T")[0],
        dueFormatted: "In 2 days",
        category: "3D & Concept Design",
        client: secondLead ? (secondLead.businessName || secondLead.contactPerson) : "Skyline Penthouse",
        leadId: secondLead?.id,
        leadName: secondLead?.contactPerson,
        leadCompany: secondLead?.businessName,
        leadStage: secondLead?.status || "Concept & Moodboard",
      },
      {
        title: "Prepare detailed BOQ & itemized quotation with vendor pricing",
        description: "Calculate square footage for false ceiling, custom modular cabinetry, and hardware fittings (Blum/Hafele).",
        completed: false,
        priority: "normal",
        dueDate: new Date(Date.now() + 4 * 86400000).toISOString().split("T")[0],
        dueFormatted: "In 4 days",
        category: "Quotation & BOQ",
        client: firstLead ? (firstLead.businessName || firstLead.contactPerson) : "Luxury Residence",
        leadId: firstLead?.id,
        leadName: firstLead?.contactPerson,
        leadCompany: firstLead?.businessName,
        leadStage: firstLead?.status || "Quotation & BOQ Approval",
      },
      {
        title: "Client material selection & fabric swatches approval walkthrough",
        description: "Walk client through veneer swatches, premium velvet upholstery, and quartz countertop samples in the studio experience center.",
        completed: true,
        priority: "normal",
        dueDate: new Date(Date.now() - 86400000).toISOString().split("T")[0],
        dueFormatted: "Yesterday",
        category: "Material & Sample Selection",
        client: secondLead ? (secondLead.businessName || secondLead.contactPerson) : "Atelier Client",
        leadId: secondLead?.id,
        leadName: secondLead?.contactPerson,
        leadCompany: secondLead?.businessName,
        leadStage: secondLead?.status,
      },
    ]

    for (const t of initialTasks) {
      await saveTask(workspaceId, t as any)
    }
    console.log(`[Tasks] Seeded ${initialTasks.length} initial tasks for workspace ${workspaceId}`)
  } catch (err) {
    console.warn("Notice seeding initial tasks:", err)
  }
}
