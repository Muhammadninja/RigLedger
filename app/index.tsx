import { Redirect } from 'expo-router';

/** The ledger works locally; optional cloud login is available in Profile. */
export default function Index() { return <Redirect href="/(tabs)" />; }
