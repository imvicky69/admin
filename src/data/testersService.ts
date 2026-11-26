import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  TESTABLE_APP_OPTIONS,
  type TesterRequestItem,
  type TesterStatus,
} from "@/types/tester";

const COLLECTION_NAME = "closed_testing_requests";

export function subscribeToTesterRequests(
  onData: (items: TesterRequestItem[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const q = query(collection(db, COLLECTION_NAME), orderBy("createdAt", "desc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TesterRequestItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          appId: data.appId || "wallpapers",
          appName: data.appName || data.appId || "Xweet App",
          name: data.name || "Unknown",
          email: data.email || "",
          device: data.device || null,
          status: (data.status as TesterStatus) || "pending",
          source: data.source,
          optInUrl: data.optInUrl || null,
          notes: data.notes || null,
          lastEmailType: data.lastEmailType || null,
          lastEmailSentAt: data.lastEmailSentAt || null,
          lastEmailMessageId: data.lastEmailMessageId || null,
          emailSentCount: typeof data.emailSentCount === "number" ? data.emailSentCount : 0,
          emailError: data.emailError || null,
          createdAt: data.createdAt || null,
          updatedAt: data.updatedAt || null,
          approvedAt: data.approvedAt || null,
        };
      });
      onData(items);
    },
    (err) => {
      console.error("Failed to subscribe to closed_testing_requests:", err);
      onError?.(err);
    }
  );
}

/**
 * Approves a closed-testing request in Firestore.
 * Setting status = "approved" triggers `onTesterRequestUpdated` in xweet-backend,
 * which automatically sends the `tester_approved` email via Zoho SMTP.
 */
export async function approveTesterRequest(
  id: string,
  optInUrl?: string,
  notes?: string
): Promise<void> {
  const ref = doc(db, COLLECTION_NAME, id);
  await updateDoc(ref, {
    status: "approved",
    ...(optInUrl ? { optInUrl: optInUrl.trim() } : {}),
    ...(notes !== undefined ? { notes: notes.trim() || null } : {}),
    approvedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateTesterStatus(
  id: string,
  status: TesterStatus,
  notes?: string
): Promise<void> {
  const ref = doc(db, COLLECTION_NAME, id);
  await updateDoc(ref, {
    status,
    ...(notes !== undefined ? { notes: notes.trim() || null } : {}),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Manually adds a tester request from Xweet Suite.
 * Creating this document triggers `onTesterRequestCreated` in xweet-backend
 * to send the `tester_joined` email automatically.
 */
export async function addTesterRequest(input: {
  name: string;
  email: string;
  appId: string;
  device?: string;
  optInUrl?: string;
}): Promise<string> {
  const appMeta = TESTABLE_APP_OPTIONS.find((a) => a.id === input.appId);
  const docRef = await addDoc(collection(db, COLLECTION_NAME), {
    appId: input.appId,
    appName: appMeta?.name || input.appId,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    device: input.device?.trim() || null,
    optInUrl: input.optInUrl?.trim() || appMeta?.defaultOptInUrl || null,
    status: "pending",
    source: "xweet-suite/manual",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function deleteTesterRequest(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION_NAME, id));
}
