import { onlineManager } from '@tanstack/react-query';
import { makeQueryClient } from './router';

afterEach(() => {
  onlineManager.setOnline(true);
});

test('offline, a query and a mutation fail at once instead of waiting without a word', async () => {
  onlineManager.setOnline(false);
  const client = makeQueryClient();
  const offline = () => Promise.reject(new Error('offline'));
  await expect(client.query({ queryKey: ['x'], queryFn: offline, retry: false })).rejects.toThrow(
    'offline',
  );
  const mutation = client.getMutationCache().build(client, { mutationFn: offline });
  await expect(mutation.execute(undefined)).rejects.toThrow('offline');
  client.clear();
});
