import { db } from "@/lib/firebase"
import {
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "firebase/firestore"
import type { LeadItem } from "@/types/lead"

export const getLeadsCollectionRef = (workspaceId: string) => collection(db, "workspaces", workspaceId, "leads")

export const subscribeToLeads = (workspaceId: string, callback: (leads: LeadItem[]) => void) => {
  const q = query(getLeadsCollectionRef(workspaceId), orderBy("createdAt", "desc"))
  return onSnapshot(
    q,
    (snapshot) => {
      const leads: LeadItem[] = []
      snapshot.forEach((doc) => {
        leads.push({ id: doc.id, ...doc.data() } as LeadItem)
      })
      callback(leads)
    },
    (error) => {
      console.warn(`Firestore subscribeToLeads notice (${workspaceId}):`, error.message)
    }
  )
}

export const saveLead = async (workspaceId: string, lead: LeadItem) => {
  if (!lead.id) lead.id = `lead-${Date.now()}`
  const docRef = doc(getLeadsCollectionRef(workspaceId), lead.id)
  // Strip any undefined keys to avoid Firestore serialization errors
  const cleanLead = JSON.parse(JSON.stringify(lead))
  await setDoc(docRef, { ...cleanLead, updatedAt: serverTimestamp() }, { merge: true })
}

export const deleteLead = async (workspaceId: string, leadId: string) => {
  const docRef = doc(getLeadsCollectionRef(workspaceId), leadId)
  await deleteDoc(docRef)
}

/**
 * Migrates any orphaned leads from temporary 'shared' collection to the proper user workspace.
 */
export const migrateSharedLeadsToUserWorkspace = async (targetUid: string) => {
  if (!targetUid || targetUid === "shared") return
  try {
    const sharedCol = collection(db, "workspaces", "shared", "leads")
    const snapshot = await getDocs(sharedCol)
    if (!snapshot.empty) {
      for (const d of snapshot.docs) {
        const leadData = d.data()
        const targetDocRef = doc(collection(db, "workspaces", targetUid, "leads"), d.id)
        await setDoc(targetDocRef, { ...leadData, updatedAt: serverTimestamp() }, { merge: true })
        await deleteDoc(d.ref).catch(() => {})
      }
      console.log(`[Workspace Migration] Transferred ${snapshot.size} leads from 'shared' to user workspace '${targetUid}'`)
    }
  } catch (e) {
    console.warn("Lead migration from shared notice:", e)
  }
}

