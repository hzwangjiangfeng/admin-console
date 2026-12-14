import { useLayoutEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Outlet } from 'react-router';
import { watchSession } from './lib/authSession';

export default function App() {
  const client = useQueryClient();
  useLayoutEffect(() => watchSession(client), [client]);
  return <Outlet />;
}
