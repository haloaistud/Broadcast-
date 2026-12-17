import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AuthUser,
  LoginEventRecord,
  ProfileLinks,
  PublicUserProfile,
} from '../types/studio';

// Volumetric bounds synchronized verbatim with firebase-blueprint.json
const UID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const ALLOWED_TOPICS = new Set(['#LiveMusic', '#TechTalks', '#Podcasts', '#Gaming']);
const ALLOWED_PUBLIC_ROLES = new Set(['viewer', 'broadcaster', 'creator']);
const BOOTSTRAPPED_ADMIN_EMAIL = 'apollolenior@gmail.com';

const DISPLAY_NAME_MAX = 40;
const TAGLINE_MAX = 90;
const BIO_MAX = 160;
const LINK_URL_MAX = 320;
const EMAIL_MAX = 160;
const USER_AGENT_MAX = 240;

export interface ProfileUpdateDbPayload {
  displayName: string;
  tagline: string;
  bio: string;
  favoriteTopic: string;
  avatarColor: string;
  links: ProfileLinks;
  role?: 'viewer' | 'broadcaster' | 'creator';
}

function toIsoString(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (ts && typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof ts === 'string' && ts) return ts;
  return new Date().toISOString();
}

function sanitizeHttpUrlForDb(raw: unknown, platform?: 'twitter'): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (platform === 'twitter' && /^@[a-zA-Z0-9_]{1,20}$/.test(val)) {
    return `https://x.com/${val.slice(1)}`.slice(0, LINK_URL_MAX);
  }
  try {
    const parsed = new URL(
      val.startsWith('http://') || val.startsWith('https://') ? val : `https://${val}`
    );
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, LINK_URL_MAX);
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeLinksForDb(links?: ProfileLinks): {
  website: string;
  twitter: string;
  youtube: string;
} {
  return {
    website: sanitizeHttpUrlForDb(links?.website),
    twitter: sanitizeHttpUrlForDb(links?.twitter, 'twitter'),
    youtube: sanitizeHttpUrlForDb(links?.youtube),
  };
}

function clampDisplayName(raw: string | null | undefined, emailFallback?: string | null): string {
  const candidate = String(raw || emailFallback?.split('@')[0] || 'Creator')
    .trim()
    .slice(0, DISPLAY_NAME_MAX);
  return candidate.length >= 2 ? candidate : 'Creator';
}

function clampTopic(raw?: string): '#LiveMusic' | '#TechTalks' | '#Podcasts' | '#Gaming' {
  const trimmed = String(raw || '').trim();
  if (ALLOWED_TOPICS.has(trimmed)) {
    return trimmed as '#LiveMusic' | '#TechTalks' | '#Podcasts' | '#Gaming';
  }
  return '#LiveMusic';
}

function clampAvatarColor(raw?: string): string {
  const trimmed = String(raw || '').trim();
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed : '#6366f1';
}

function clampProvider(firebaseUser: FirebaseUser): 'google.com' | 'password' {
  const pid = firebaseUser.providerData?.[0]?.providerId;
  return pid === 'password' ? 'password' : 'google.com';
}

export async function syncFirebaseLoginAndProfile(
  firebaseUser: FirebaseUser,
  options: { rememberMe?: boolean; recordLoginEvent?: boolean } = {}
): Promise<{ user: AuthUser; loginHistory: LoginEventRecord[] }> {
  const uid = firebaseUser.uid;
  if (!UID_PATTERN.test(uid)) {
    throw new Error('Invalid Firebase UID format.');
  }

  const userPath = `users/${uid}`;
  const publicPath = `publicProfiles/${uid}`;
  const adminPath = `admins/${uid}`;

  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  let publicSnap;
  try {
    publicSnap = await getDoc(doc(db, 'publicProfiles', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, publicPath);
  }

  let isDbAdmin =
    Boolean(firebaseUser.emailVerified) &&
    firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
  if (!isDbAdmin) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      isDbAdmin = adminSnap.exists();
    } catch {
      isDbAdmin = false;
    }
  }

  const provider = clampProvider(firebaseUser);
  const existingUserData = userSnap.exists() ? userSnap.data() : null;
  const existingPublicData = publicSnap.exists() ? publicSnap.data() : null;

  const rememberMe =
    options.rememberMe !== undefined
      ? Boolean(options.rememberMe)
      : typeof existingUserData?.rememberMe === 'boolean'
      ? existingUserData.rememberMe
      : true;

  const initialDisplayName = clampDisplayName(firebaseUser.displayName, firebaseUser.email);
  const hasRealInitialName = Boolean(
    firebaseUser.displayName && firebaseUser.displayName.trim().length >= 2
  );
  const profileCompleted =
    typeof existingPublicData?.profileCompleted === 'boolean'
      ? existingPublicData.profileCompleted
      : typeof existingUserData?.profileCompleted === 'boolean'
      ? existingUserData.profileCompleted
      : hasRealInitialName;

  const shouldRecordLoginEvent = Boolean(options.recordLoginEvent) || !userSnap.exists();
  const needsBatchWrite =
    !userSnap.exists() || !publicSnap.exists() || Boolean(options.recordLoginEvent);

  if (needsBatchWrite) {
    const batch = writeBatch(db);
    const email = String(firebaseUser.email || '')
      .trim()
      .toLowerCase()
      .slice(0, EMAIL_MAX);

    if (!userSnap.exists()) {
      batch.set(doc(db, 'users', uid), {
        uid,
        email,
        provider,
        rememberMe,
        profileCompleted,
        loginCount: 1,
        lastLoginAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (options.recordLoginEvent) {
      const prevCount =
        typeof existingUserData?.loginCount === 'number' && existingUserData.loginCount >= 1
          ? Math.floor(existingUserData.loginCount)
          : 1;
      batch.update(doc(db, 'users', uid), {
        provider,
        rememberMe,
        loginCount: prevCount + 1,
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (shouldRecordLoginEvent) {
      const evtId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const ua = (typeof navigator !== 'undefined' ? navigator.userAgent : 'web').slice(
        0,
        USER_AGENT_MAX
      );
      batch.set(doc(db, 'users', uid, 'loginEvents', evtId), {
        uid,
        provider,
        rememberMe,
        userAgent: ua,
        loggedInAt: serverTimestamp(),
      });
    }

    if (!publicSnap.exists()) {
      batch.set(doc(db, 'publicProfiles', uid), {
        uid,
        displayName: initialDisplayName,
        tagline: 'Creator on Superstar Hub',
        bio: 'Creator and live audio host on Superstar Broadcast Hub.',
        favoriteTopic: '#LiveMusic',
        avatarColor: '#6366f1',
        links: { website: '', twitter: '', youtube: '' },
        role: 'creator',
        isRegistered: true,
        profileCompleted,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }

    // Re-read synchronized server timestamps after batch write
    try {
      userSnap = await getDoc(doc(db, 'users', uid));
      publicSnap = await getDoc(doc(db, 'publicProfiles', uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, userPath);
    }
  }

  const finalUserData = userSnap.data() || {};
  const finalPublicData = publicSnap.data() || {};

  const loginHistory = await fetchLoginEventsForUser(uid);

  const authUser: AuthUser = {
    id: uid,
    email: String(finalUserData.email || firebaseUser.email || ''),
    displayName: String(finalPublicData.displayName || initialDisplayName),
    tagline: String(finalPublicData.tagline || 'Creator on Superstar Hub'),
    bio: String(finalPublicData.bio || 'Creator and live audio host on Superstar Broadcast Hub.'),
    favoriteTopic: String(finalPublicData.favoriteTopic || '#LiveMusic'),
    avatarColor: clampAvatarColor(finalPublicData.avatarColor),
    links: {
      website: finalPublicData.links?.website || undefined,
      twitter: finalPublicData.links?.twitter || undefined,
      youtube: finalPublicData.links?.youtube || undefined,
    },
    profileCompleted: Boolean(finalPublicData.profileCompleted ?? finalUserData.profileCompleted),
    isAdmin: isDbAdmin,
    provider: String(finalUserData.provider || provider),
    rememberMe: Boolean(finalUserData.rememberMe ?? rememberMe),
    loginCount: Number(finalUserData.loginCount || 1),
    lastLoginAt: toIsoString(finalUserData.lastLoginAt),
    createdAt: toIsoString(finalPublicData.createdAt || finalUserData.createdAt),
  };

  return { user: authUser, loginHistory };
}

export async function fetchLoginEventsForUser(uid: string): Promise<LoginEventRecord[]> {
  if (!UID_PATTERN.test(uid)) return [];
  const eventsPath = `users/${uid}/loginEvents`;
  try {
    const q = query(collection(db, 'users', uid, 'loginEvents'), where('uid', '==', uid), limit(20));
    const snap = await getDocs(q);
    const items: LoginEventRecord[] = snap.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid || uid),
        provider: String(data.provider || 'google.com'),
        rememberMe: Boolean(data.rememberMe),
        userAgent: String(data.userAgent || ''),
        loggedInAt: toIsoString(data.loggedInAt),
      };
    });
    items.sort((a, b) => new Date(b.loggedInAt).getTime() - new Date(a.loggedInAt).getTime());
    return items.slice(0, 10);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, eventsPath);
  }
}

export async function saveCreatorProfileToFirestore(
  firebaseUser: FirebaseUser,
  payload: ProfileUpdateDbPayload
): Promise<AuthUser> {
  const uid = firebaseUser.uid;
  if (!UID_PATTERN.test(uid)) {
    throw new Error('Invalid user UID.');
  }

  const displayName = String(payload.displayName || '')
    .trim()
    .slice(0, DISPLAY_NAME_MAX);
  if (displayName.length < 2) {
    throw new Error('Display name must be at least 2 characters.');
  }

  const tagline = (String(payload.tagline || '').trim() || 'Creator on Superstar Hub').slice(
    0,
    TAGLINE_MAX
  );
  const bio = (
    String(payload.bio || '').trim() || 'Creator and live audio host on Superstar Broadcast Hub.'
  ).slice(0, BIO_MAX);
  const favoriteTopic = clampTopic(payload.favoriteTopic);
  const avatarColor = clampAvatarColor(payload.avatarColor);
  const links = sanitizeLinksForDb(payload.links);
  const role =
    payload.role && ALLOWED_PUBLIC_ROLES.has(payload.role) ? payload.role : 'creator';

  const publicRef = doc(db, 'publicProfiles', uid);
  const userRef = doc(db, 'users', uid);

  let publicSnap;
  let userSnap;
  try {
    publicSnap = await getDoc(publicRef);
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `publicProfiles/${uid}`);
  }

  const batch = writeBatch(db);
  const email = String(firebaseUser.email || '')
    .trim()
    .toLowerCase()
    .slice(0, EMAIL_MAX);
  const provider = clampProvider(firebaseUser);

  if (!userSnap.exists()) {
    batch.set(userRef, {
      uid,
      email,
      provider,
      rememberMe: true,
      profileCompleted: true,
      loginCount: 1,
      lastLoginAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(userRef, {
      profileCompleted: true,
      updatedAt: serverTimestamp(),
    });
  }

  if (!publicSnap.exists()) {
    batch.set(publicRef, {
      uid,
      displayName,
      tagline,
      bio,
      favoriteTopic,
      avatarColor,
      links,
      role,
      isRegistered: true,
      profileCompleted: true,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(publicRef, {
      displayName,
      tagline,
      bio,
      favoriteTopic,
      avatarColor,
      links,
      role,
      profileCompleted: true,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${uid}`);
  }

  const synced = await syncFirebaseLoginAndProfile(firebaseUser, { recordLoginEvent: false });
  return synced.user;
}

export async function fetchPublicProfileFromFirestore(
  profileId: string
): Promise<PublicUserProfile | null> {
  if (!profileId || !UID_PATTERN.test(profileId) || profileId.length > 128) {
    return null;
  }
  const path = `publicProfiles/${profileId}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', profileId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      displayName: String(data.displayName || 'Creator'),
      role: String(data.role || 'creator'),
      isRegistered: Boolean(data.isRegistered ?? true),
      tagline: String(data.tagline || 'Creator on Superstar Hub'),
      bio: String(data.bio || 'Creator on Superstar Broadcast Hub.'),
      favoriteTopic: String(data.favoriteTopic || '#Podcasts'),
      avatarColor: clampAvatarColor(data.avatarColor),
      links: {
        website: data.links?.website || undefined,
        twitter: data.links?.twitter || undefined,
        youtube: data.links?.youtube || undefined,
      },
      createdAt: toIsoString(data.createdAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}
