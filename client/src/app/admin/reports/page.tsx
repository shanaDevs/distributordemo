'use client';

import { PageTransition } from '@/components/motion';
import { PageLayout } from '@/components/layout/page-layout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { 
  FileText, TrendingUp, Users, MapPin, 
  ChevronRight, ArrowUpRight, History, AlertCircle, Building2
} from 'lucide-react';
import Link from 'next/link';

export default function ReportsDashboard() {
  const reports = [
    {
      title: 'Financial Ledger',
      description: 'View full transaction history and credit summaries grouped by customer, ref, or route.',
      href: '/admin/reports/ledger',
      icon: History,
      color: 'bg-violet-500',
      tag: 'New'
    },
    {
      title: 'Outstanding Report',
      description: 'Detailed list of all unpaid credits and pending cheques with overdue reminders.',
      href: '/admin/reports/outstanding',
      icon: AlertCircle,
      color: 'bg-amber-500'
    },
    {
      title: 'Sales Summary',
      description: 'Daily and periodic sales performance analysis with route-wise breakdowns.',
      href: '/admin/reports/sales',
      icon: TrendingUp,
      color: 'bg-emerald-500'
    },
    {
      title: 'Cement Outstanding',
      description: 'Import and manage daily Lanwa Cement outstanding reports. Filter by rep, customer, and date. Export as Excel or PDF.',
      href: '/admin/cement-summary',
      icon: Building2,
      color: 'bg-blue-600',
      tag: 'New'
    }
  ];

  return (
    <PageTransition>
      <PageLayout
        title="Reports Central"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Reports' },
        ]}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {reports.map((report) => (
            <Link href={report.href} key={report.title} className="group">
              <Card className="h-full border-border/50 bg-card/50 backdrop-blur-xl hover:shadow-2xl hover:border-primary/50 transition-all duration-300 overflow-hidden relative">
                <div className="absolute top-0 right-0 p-4">
                  <ArrowUpRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <CardHeader className="pb-2">
                  <div className={`w-12 h-12 rounded-2xl ${report.color} flex items-center justify-center text-white mb-4 shadow-lg group-hover:scale-110 transition-transform`}>
                    <report.icon className="w-6 h-6" />
                  </div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-xl font-bold">{report.title}</CardTitle>
                    {report.tag && (
                      <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase">
                        {report.tag}
                      </span>
                    )}
                  </div>
                  <CardDescription className="text-sm line-clamp-2">
                    {report.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center text-primary text-sm font-bold mt-4 opacity-0 group-hover:opacity-100 transition-opacity">
                    Access Report <ChevronRight className="w-4 h-4 ml-1" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {/* Quick Stats / Placeholder for future enhancements */}
        <div className="mt-12 p-8 rounded-[2.5rem] bg-muted/20 border border-dashed border-border flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-full bg-background flex items-center justify-center mb-4">
            <FileText className="w-8 h-8 text-muted-foreground/40" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Custom Reports</h3>
          <p className="text-sm text-muted-foreground max-w-md mt-2">
            Need a specific data export or a custom visual report? Contact the system administrator for business intelligence extensions.
          </p>
        </div>
      </PageLayout>
    </PageTransition>
  );
}
