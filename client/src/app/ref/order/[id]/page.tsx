'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RefOrderRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/ref/finance');
  }, [router]);

  return null;
}
