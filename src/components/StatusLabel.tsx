import { CheckCircle2, Clock, PauseCircle, XCircle } from 'lucide-react';
import { MembershipStatus } from '../types/gym';

interface StatusLabelProps {
  status: MembershipStatus;
  expiringSoon?: boolean;
  daysLeft?: number;
}

export function StatusLabel({ status, expiringSoon, daysLeft }: StatusLabelProps) {
  if (expiringSoon && status === 'Active') {
    const label =
      daysLeft === 0 ? 'Expires Today' : daysLeft === 1 ? '1 Day Left' : `${daysLeft} Days Left`;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Expiring ({label})</span>
      </span>
    );
  }

  if (status === 'Active') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Active</span>
      </span>
    );
  }

  if (status === 'Expired') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Expired</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
      <PauseCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Inactive</span>
    </span>
  );
}
