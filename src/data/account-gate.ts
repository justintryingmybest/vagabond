/**
 * Visitors can try everything without an account. A few things only make
 * sense with one (publishing, inviting friends); this sends the visitor to
 * sign up for those, and says why.
 */
import { router } from 'expo-router';

import { useAuth } from './auth';
import { useTrips } from './trip-store';

export type AccountReason = 'publish' | 'invite' | 'save' | 'photos';

/** Returns a check: true when the visitor was sent to sign up (so the caller stops). */
export function useAccountGate() {
  const auth = useAuth();
  const store = useTrips();
  return (reason: AccountReason) => {
    // Without Supabase there are no accounts; the demo keeps working on its own.
    if (store.cloud || !auth.cloudAvailable) return false;
    router.push({ pathname: '/sign-in', params: { reason } });
    return true;
  };
}
