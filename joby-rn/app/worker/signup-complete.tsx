import { Redirect } from 'expo-router';

/** Pantalla vieja con datos de ejemplo: los enlaces guardados van a la real. */
export default function OldPage() {
  return <Redirect href="/worker-signup" />;
}
