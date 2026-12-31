interface DashboardShellProps {
  children: React.ReactNode;
}

export default function DashboardShell({ children }: DashboardShellProps) {
  return (
    // `safe-bottom`: نوار پایین موبایل fixed است؛ بدون رزرو فضا، آخرین
    // کارت/ردیف صفحه زیر آن گم می‌شود. در دسکتاپ نوار پایین نیست.
    <div className="safe-bottom space-y-2 lg:space-y-5 lg:pb-0">{children}</div>
  );
}
