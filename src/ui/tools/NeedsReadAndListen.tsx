import { useRouter } from 'expo-router';
import { Button, EmptyState } from '../kit';

/**
 * What a tool that writes with Claude shows while Read & Listen is off (Sentences, Situations, the
 * journal, Grammar): what the tool does, and a button to the setting that turns it on.
 */
export function NeedsReadAndListen({ name, body }: { name: string; body: string }) {
  const router = useRouter();
  return (
    <EmptyState icon="headphones" title={`${name} uses your server`} body={body}>
      <Button label="Turn on your server" onPress={() => router.push('/read-settings')} />
    </EmptyState>
  );
}
