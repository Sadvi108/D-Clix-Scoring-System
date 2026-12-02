// Dev only: shows the maintenance cover with a sample note. The real /meta check (every 10 s) lifts
// it again, since the server is not in maintenance.
import { Redirect } from 'expo-router';
import { useEffect } from 'react';
import { maintenance } from '@/live';

export default function MaintenancePreview() {
  useEffect(() => { if (__DEV__) maintenance.enter('Preview: the scoring server is being updated. Back in a few minutes.'); }, []);
  return <Redirect href="/" />;
}
