export type TesterStatus = "pending" | "approved" | "rejected";

export interface TesterRequestItem {
  id: string;
  appId: string;
  appName: string;
  name: string;
  email: string;
  device?: string | null;
  status: TesterStatus;
  source?: string;
  optInUrl?: string | null;
  notes?: string | null;
  lastEmailType?: string | null;
  lastEmailSentAt?: unknown;
  lastEmailMessageId?: string | null;
  emailSentCount?: number;
  emailError?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
  approvedAt?: unknown;
}

export const TESTABLE_APP_OPTIONS = [
  {
    id: "wallpapers",
    name: "Xweet Wallpapers",
    defaultOptInUrl: "https://play.google.com/store/apps/details?id=in.xweet.wallpapers",
  },
  {
    id: "xweet-games",
    name: "Xweet Games",
    defaultOptInUrl: "https://play.google.com/store/apps/details?id=in.xweet.games",
  },
  {
    id: "infyn-dl",
    name: "Infyn DL",
    defaultOptInUrl: "https://github.com/imvicky69/infyn-dl/releases",
  },
  {
    id: "smiley-pdf",
    name: "Smiley PDF",
    defaultOptInUrl: "https://play.google.com/store/apps/details?id=in.xweet.smileypdf",
  },
  {
    id: "indivio",
    name: "Indivio",
    defaultOptInUrl: "https://indivio.xweet.in",
  },
] as const;
