import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;
let initializedProjectId: string | null = null;

function loadFirebaseAppletConfig(): FirebaseAppletConfig | null {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (!parsed?.projectId || parsed.projectId === 'remixed-project-id') {
      return null;
    }
    cachedConfig = parsed;
    return parsed;
  } catch {
    return null;
  }
}

function getFirebaseAdminApp() {
  const cfg = loadFirebaseAppletConfig();
  if (!cfg?.projectId) return null;
  if (getApps().length > 0) {
    return getApp();
  }
  initializedProjectId = cfg.projectId;
  return initializeApp({ projectId: cfg.projectId });
}

/**
 * Verifies a Firebase ID token using Google's public JWKS certificates (requires zero IAM).
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken | null> {
  if (!idToken || typeof idToken !== 'string' || !idToken.includes('.')) {
    return null;
  }
  const app = getFirebaseAdminApp();
  if (!app || !initializedProjectId) return null;
  try {
    return await getAuth(app).verifyIdToken(idToken);
  } catch {
    return null;
  }
}
