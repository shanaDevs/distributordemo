'use client';

import { motion } from 'framer-motion';
import { Package } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { ProductItem } from '@/lib/api/products';
import { formatAmount } from '@/lib/format-amount';

function formatPrice(v: string | number) {
  return formatAmount(v);
}

interface ProductCardProps {
  product: ProductItem;
  onClick: () => void;
  availableQty?: number;
  index?: number;
}

export function ProductCard({ product, onClick, availableQty, index = 0 }: ProductCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.2 }}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
    >
      <Card
        className="cursor-pointer border-border bg-card hover:border-primary/50 hover:shadow-md transition-all overflow-hidden"
        onClick={onClick}
      >
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-muted p-2.5">
              <Package className="h-6 w-6 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-foreground truncate">{product.name}</p>
              <p className="text-xs font-mono text-muted-foreground">{product.code}</p>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">
                  {formatPrice(product.selling ?? product.mrp ?? 0)}
                </span>
                {availableQty !== undefined && (
                  <span className="text-xs text-muted-foreground">
                    · {availableQty} available
                  </span>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
