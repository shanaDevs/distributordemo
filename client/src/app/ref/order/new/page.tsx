'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function RefOrderNewRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId');

  useEffect(() => {
    router.replace(customerId ? `/ref/finance?customerId=${customerId}` : '/ref/finance');
  }, [router, customerId]);

  return null;
}
