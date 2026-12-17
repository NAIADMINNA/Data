import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Crown,
  FilePlus2,
  History,
  MapPin,
  Pencil,
  ShieldCheck,
  Trash2,
  Upload,
  UserCog,
  Users,
} from 'lucide-react';
import {
  formatRelativeThai,
  getStaffTypeColor,
  STAFF_TYPE_COLORS,
  STAFF_TYPE_FALLBACK_COLOR,
} from '../constants/divisions';
import { ActivityEntry, ActivityKind, Division, StaffMember } from '../types';

interface DashboardViewProps {
  divisions: Division[];
  staff: StaffMember[];
  activity: ActivityEntry[];
  onOpenDivision: (divisionId: string) => void;
  onOpenPending: () => void;
  onOpenReport: () => void;
}

const NO_TYPE_LABEL = 'ไม่ระบุประเภท';

function Card({
  title,
  subtitle,
  icon,
  right,
  className = '',
  delay = 0,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  right?: ReactNode;
  className?: string;
  delay?: number;
  children: ReactNode;
}) {
  return (
    <section
      style={{ animationDelay: `${delay}ms` }}
      className={`animate-rise-in flex flex-col bg-white border border-slate-200/85 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-14px_rgba(15,23,42,0.08)] p-5 ${className}`}
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="font-heading font-semibold text-[15px] text-slate-900 truncate">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

function ProgressRing({ percent, size = 148 }: { percent: number; size?: number }) {
  const stroke = 13;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setShown(percent));
    return () => window.cancelAnimationFrame(id);
  }, [percent]);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-100"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ring-grad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-heading text-3xl font-bold tabular-nums text-slate-900 leading-none">
          {percent}
          <span className="text-base font-semibold text-slate-500">%</span>
        </span>
        <span className="mt-1 text-[11px] text-slate-500">จัดสรรแล้ว</span>
      </div>
    </div>
  );
}

function Donut({
  segments,
  total,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  total: number;
}) {
  const size = 150;
  const stroke = 24;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-100"
        />
        {total > 0 &&
          segments.map((seg) => {
            const len = (seg.value / total) * c;
            const gap = segments.length > 1 ? 2 : 0;
            const el = (
              <circle
                key={seg.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={`${Math.max(len - gap, 0)} ${c}`}
                strokeDashoffset={-offset}
              >
                <title>{`${seg.label}: ${seg.value} คน`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-heading text-2xl font-bold tabular-nums text-slate-900 leading-none">
          {total}
        </span>
        <span className="mt-1 text-[11px] text-slate-500">คน</span>
      </div>
    </div>
  );
}

const ACTIVITY_ICON: Record<ActivityKind, { icon: ReactNode; tone: string }> = {
  move: { icon: <ArrowRightLeft className="w-3.5 h-3.5" />, tone: 'bg-blue-50 text-blue-700' },
  add: { icon: <FilePlus2 className="w-3.5 h-3.5" />, tone: 'bg-emerald-50 text-emerald-700' },
  edit: { icon: <Pencil className="w-3.5 h-3.5" />, tone: 'bg-slate-100 text-slate-600' },
  delete: { icon: <Trash2 className="w-3.5 h-3.5" />, tone: 'bg-red-50 text-red-600' },
  import: { icon: <Upload className="w-3.5 h-3.5" />, tone: 'bg-emerald-50 text-emerald-700' },
  role: { icon: <Crown className="w-3.5 h-3.5" />, tone: 'bg-indigo-50 text-indigo-700' },
  place: { icon: <MapPin className="w-3.5 h-3.5" />, tone: 'bg-amber-50 text-amber-700' },
  division: { icon: <UserCog className="w-3.5 h-3.5" />, tone: 'bg-slate-100 text-slate-600' },
};

export function DashboardView({
  divisions,
  staff,
  activity,
  onOpenDivision,
  onOpenPending,
  onOpenReport,
}: DashboardViewProps) {
  const [barsReady, setBarsReady] = useState(false);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setBarsReady(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const data = useMemo(() => {
    const regular = divisions.filter((d) => !d.isPool);
    const regularIds = new Set(regular.map((d) => d.id));
    const assignedStaff = staff.filter((s) => regularIds.has(s.divisionId));
    const pending = staff.length - assignedStaff.length;
    const percent = staff.length ? Math.round((assignedStaff.length / staff.length) * 100) : 0;

    const typeOf = (s: StaffMember) => (s.staffType || '').trim() || NO_TYPE_LABEL;

    const perDivision = regular.map((div) => {
      const members = assignedStaff.filter((s) => s.divisionId === div.id);
      const byType = new Map<string, number>();
      members.forEach((m) => byType.set(typeOf(m), (byType.get(typeOf(m)) || 0) + 1));
      return {
        div,
        members,
        count: members.length,
        byType,
        groupHeads: members.filter((m) => m.leadershipRole === 'หัวหน้ากลุ่ม'),
        sectionHeads: members.filter((m) => m.leadershipRole === 'หัวหน้าฝ่าย'),
        offsite: members.filter((m) => Boolean((m.workLocation || '').trim())),
      };
    });

    const maxCount = Math.max(1, ...perDivision.map((p) => p.count));
    const avg = regular.length ? assignedStaff.length / regular.length : 0;

    const typeTotals = new Map<string, number>();
    staff.forEach((s) => typeTotals.set(typeOf(s), (typeTotals.get(typeOf(s)) || 0) + 1));
    const orderedTypes = [
      ...Object.keys(STAFF_TYPE_COLORS).filter((t) => typeTotals.has(t)),
      ...Array.from(typeTotals.keys()).filter((t) => !(t in STAFF_TYPE_COLORS)),
    ];
    const typeSegments = orderedTypes.map((label) => ({
      label,
      value: typeTotals.get(label) || 0,
      color: label === NO_TYPE_LABEL ? STAFF_TYPE_FALLBACK_COLOR : getStaffTypeColor(label),
    }));

    const roleTotals = new Map<string, number>();
    staff.forEach((s) => {
      const key = (s.role || '').trim() || 'ไม่ระบุตำแหน่ง';
      roleTotals.set(key, (roleTotals.get(key) || 0) + 1);
    });
    const topRoles = Array.from(roleTotals.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th'))
      .slice(0, 8);
    const roleKinds = roleTotals.size;

    const offsiteGroups = new Map<string, StaffMember[]>();
    assignedStaff.forEach((s) => {
      const loc = (s.workLocation || '').trim();
      if (loc) offsiteGroups.set(loc, [...(offsiteGroups.get(loc) || []), s]);
    });
    const offsiteTotal = Array.from(offsiteGroups.values()).reduce((n, g) => n + g.length, 0);

    const groupHeadCount = assignedStaff.filter((s) => s.leadershipRole === 'หัวหน้ากลุ่ม').length;
    const sectionHeadCount = assignedStaff.filter((s) => s.leadershipRole === 'หัวหน้าฝ่าย').length;

    const emptyDivs = perDivision.filter((p) => p.count === 0);
    const noHeadDivs = perDivision.filter(
      (p) => p.count > 0 && p.groupHeads.length === 0 && p.sectionHeads.length === 0
    );
    const populated = perDivision.filter((p) => p.count > 0);
    const largest = populated.length
      ? populated.reduce((a, b) => (b.count > a.count ? b : a))
      : null;
    const smallest = populated.length
      ? populated.reduce((a, b) => (b.count < a.count ? b : a))
      : null;

    return {
      regular,
      assignedCount: assignedStaff.length,
      pending,
      percent,
      perDivision,
      maxCount,
      avg,
      typeSegments,
      topRoles,
      roleKinds,
      offsiteGroups,
      offsiteTotal,
      groupHeadCount,
      sectionHeadCount,
      emptyDivs,
      noHeadDivs,
      largest,
      smallest,
    };
  }, [divisions, staff]);

  const insights: Array<{
    tone: 'warn' | 'ok' | 'info';
    title: string;
    detail: string;
    action?: { label: string; onClick: () => void };
  }> = [];

  if (staff.length === 0) {
    insights.push({
      tone: 'info',
      title: 'ยังไม่มีรายชื่อในระบบ',
      detail: 'เพิ่มเจ้าหน้าที่ทีละคนหรือนำเข้าหลายรายชื่อเพื่อเริ่มจัดสรร',
    });
  } else {
    if (data.pending > 0) {
      insights.push({
        tone: 'warn',
        title: `ยังมี ${data.pending} คนรอจัดสรรกลุ่มงาน`,
        detail: `คิดเป็น ${100 - data.percent}% ของอัตรากำลังทั้งหมด ลากวางเข้ากลุ่มงานบนบอร์ดได้เลย`,
        action: { label: 'ไปจัดสรร', onClick: onOpenPending },
      });
    }
    if (data.emptyDivs.length > 0) {
      insights.push({
        tone: 'warn',
        title: `${data.emptyDivs.length} กลุ่มงานยังไม่มีผู้สังกัด`,
        detail: data.emptyDivs.map((p) => `${p.div.num}) ${p.div.name}`).join(' · '),
      });
    }
    if (data.noHeadDivs.length > 0) {
      insights.push({
        tone: 'warn',
        title: `${data.noHeadDivs.length} กลุ่มงานยังไม่ระบุหัวหน้า`,
        detail: data.noHeadDivs.map((p) => `${p.div.num}) ${p.div.name}`).join(' · '),
      });
    }
    if (
      data.largest &&
      data.smallest &&
      data.largest.div.id !== data.smallest.div.id &&
      data.largest.count >= data.smallest.count * 2 &&
      data.largest.count - data.smallest.count >= 3
    ) {
      insights.push({
        tone: 'info',
        title: 'อัตรากำลังต่างกันมากระหว่างกลุ่มงาน',
        detail: `มากสุด ${data.largest.count} คน (${data.largest.div.num}) เทียบกับน้อยสุด ${data.smallest.count} คน (${data.smallest.div.num}) ค่าเฉลี่ย ${data.avg.toFixed(1)} คน/กลุ่ม`,
      });
    }
    if (insights.length === 0) {
      insights.push({
        tone: 'ok',
        title: 'การจัดสรรครบถ้วนเรียบร้อย',
        detail: 'ทุกรายชื่อมีสังกัด ทุกกลุ่มงานมีผู้สังกัดและหัวหน้าแล้ว พร้อมพิมพ์รายงาน',
        action: { label: 'เปิดหน้ารายงาน', onClick: onOpenReport },
      });
    }
  }

  const kpis = [
    {
      label: 'อัตรากำลังทั้งหมด',
      value: staff.length,
      hint: `${data.regular.length} กลุ่มงานในสังกัด`,
      tone: 'text-slate-900',
      icon: <Users className="w-4 h-4" />,
      chip: 'bg-slate-100 text-slate-600',
    },
    {
      label: 'จัดสรรแล้ว',
      value: data.assignedCount,
      hint: `เฉลี่ย ${data.avg.toFixed(1)} คน/กลุ่มงาน`,
      tone: 'text-blue-700',
      icon: <CheckCircle2 className="w-4 h-4" />,
      chip: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'หัวหน้ากลุ่ม / ฝ่าย',
      value: `${data.groupHeadCount} / ${data.sectionHeadCount}`,
      hint: 'ผู้รับผิดชอบกลุ่มงานที่ระบุแล้ว',
      tone: 'text-indigo-700',
      icon: <Crown className="w-4 h-4" />,
      chip: 'bg-indigo-50 text-indigo-700',
    },
    {
      label: 'ปฏิบัติงานที่อื่น',
      value: data.offsiteTotal,
      hint: `${data.offsiteGroups.size} สถานที่`,
      tone: data.offsiteTotal > 0 ? 'text-amber-700' : 'text-slate-700',
      icon: <MapPin className="w-4 h-4" />,
      chip: 'bg-amber-50 text-amber-700',
    },
  ];

  return (
    <div className="space-y-5">
      {/* แถวบน: วงแหวนความคืบหน้า + ข้อสังเกต */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card
          title="ความคืบหน้าการจัดสรร"
          subtitle="สัดส่วนผู้ที่มีสังกัดกลุ่มงานแล้ว"
          icon={<ShieldCheck className="w-4 h-4" />}
          className="xl:col-span-5"
        >
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <ProgressRing percent={data.percent} />
            <div className="grid grid-cols-2 gap-3 w-full">
              {kpis.map((k) => (
                <div
                  key={k.label}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 min-w-0"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${k.chip}`}
                    >
                      {k.icon}
                    </span>
                    <span className="text-[11px] text-slate-500 leading-tight truncate">
                      {k.label}
                    </span>
                  </div>
                  <div
                    className={`mt-1.5 font-heading text-xl font-bold tabular-nums leading-none ${k.tone}`}
                  >
                    {k.value}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 truncate">{k.hint}</div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card
          title="ข้อสังเกตและสิ่งที่ควรตรวจสอบ"
          subtitle="สรุปอัตโนมัติจากข้อมูลปัจจุบัน"
          icon={<AlertTriangle className="w-4 h-4" />}
          className="xl:col-span-7"
          delay={60}
        >
          <ul className="space-y-2.5">
            {insights.map((item, idx) => (
              <li
                key={idx}
                className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 ${
                  item.tone === 'warn'
                    ? 'bg-amber-50/70 border-amber-200/80'
                    : item.tone === 'ok'
                      ? 'bg-emerald-50/70 border-emerald-200/80'
                      : 'bg-blue-50/60 border-blue-200/70'
                }`}
              >
                <span
                  className={`mt-0.5 shrink-0 ${
                    item.tone === 'warn'
                      ? 'text-amber-600'
                      : item.tone === 'ok'
                        ? 'text-emerald-600'
                        : 'text-blue-600'
                  }`}
                >
                  {item.tone === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <AlertTriangle className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-heading text-sm font-semibold text-slate-900">
                    {item.title}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {item.detail}
                  </div>
                </div>
                {item.action && (
                  <button
                    type="button"
                    onClick={item.action.onClick}
                    className="shrink-0 inline-flex items-center gap-1 font-heading text-xs font-medium text-blue-700 hover:text-blue-900 bg-white hover:bg-blue-50 border border-slate-200/90 px-2.5 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {item.action.label}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* แถวกลาง: อัตรากำลังรายกลุ่มงาน + ประเภทบุคลากร */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card
          title="อัตรากำลังรายกลุ่มงาน"
          subtitle="แยกสีตามประเภทบุคลากร · เส้นประคือค่าเฉลี่ย · คลิกเพื่อเปิดกลุ่มงาน"
          icon={<Users className="w-4 h-4" />}
          className="xl:col-span-8"
          delay={100}
        >
          {data.regular.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">ยังไม่มีกลุ่มงาน</p>
          ) : (
            <ul className="space-y-3">
              {data.perDivision.map(({ div, count, byType }) => {
                const widthPct = (count / data.maxCount) * 100;
                const avgPct = (data.avg / data.maxCount) * 100;
                return (
                  <li key={div.id}>
                    <button
                      type="button"
                      onClick={() => onOpenDivision(div.id)}
                      className="group w-full text-left rounded-xl px-2 py-1.5 -mx-2 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-800 font-heading text-[11px] font-bold tabular-nums flex items-center justify-center shrink-0">
                            {div.num}
                          </span>
                          <span className="text-[13px] text-slate-800 truncate group-hover:text-blue-700 transition-colors">
                            {div.name}
                          </span>
                        </div>
                        <span className="font-heading text-sm font-semibold tabular-nums text-slate-900 shrink-0">
                          {count}
                          <span className="text-xs font-normal text-slate-400"> คน</span>
                        </span>
                      </div>
                      <div className="relative mt-1.5 h-3 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="absolute inset-y-0 left-0 flex rounded-full overflow-hidden"
                          style={{
                            width: barsReady ? `${widthPct}%` : '0%',
                            transition: 'width 0.8s cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                        >
                          {Array.from(byType.entries()).map(([label, n]) => (
                            <span
                              key={label}
                              title={`${label}: ${n} คน`}
                              style={{
                                width: `${(n / Math.max(count, 1)) * 100}%`,
                                backgroundColor:
                                  label === NO_TYPE_LABEL
                                    ? STAFF_TYPE_FALLBACK_COLOR
                                    : getStaffTypeColor(label),
                              }}
                            />
                          ))}
                        </div>
                        {data.avg > 0 && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 border-l border-dashed border-slate-500/70"
                            style={{ left: `${avgPct}%` }}
                          />
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card
          title="ประเภทบุคลากร"
          subtitle="ภาพรวมทุกรายชื่อ"
          icon={<UserCog className="w-4 h-4" />}
          className="xl:col-span-4"
          delay={140}
        >
          <div className="flex flex-col items-center justify-center gap-5 flex-1">
            <Donut segments={data.typeSegments} total={staff.length} />
            <ul className="w-full space-y-1.5">
              {data.typeSegments.map((seg) => (
                <li key={seg.label} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="text-slate-700 truncate">{seg.label}</span>
                  </span>
                  <span className="tabular-nums text-slate-900 font-medium shrink-0">
                    {seg.value}
                    <span className="text-xs text-slate-400 font-normal">
                      {' '}
                      · {staff.length ? Math.round((seg.value / staff.length) * 100) : 0}%
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      {/* แถวล่าง: หัวหน้า / ตำแหน่ง */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card
          title="หัวหน้ากลุ่มงาน"
          subtitle="ตรวจสอบว่าทุกกลุ่มงานมีผู้รับผิดชอบ"
          icon={<Crown className="w-4 h-4" />}
          className="xl:col-span-7"
          delay={180}
        >
          <ul className="divide-y divide-slate-100">
            {data.perDivision.map(({ div, count, groupHeads, sectionHeads }) => (
              <li key={div.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
                <div className="flex items-center gap-2 sm:w-[44%] min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 font-heading text-[11px] font-bold tabular-nums flex items-center justify-center shrink-0">
                    {div.num}
                  </span>
                  <span className="text-[13px] text-slate-700 truncate">{div.name}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                  {groupHeads.map((h) => (
                    <span
                      key={h.id}
                      className="inline-flex items-center gap-1 text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200/80 rounded-full px-2.5 py-0.5"
                    >
                      <Crown className="w-3 h-3" aria-hidden="true" />
                      {h.name}
                    </span>
                  ))}
                  {sectionHeads.map((h) => (
                    <span
                      key={h.id}
                      className="inline-flex items-center gap-1 text-xs font-medium bg-indigo-50 text-indigo-800 border border-indigo-200/80 rounded-full px-2.5 py-0.5"
                    >
                      <Crown className="w-3 h-3" aria-hidden="true" />
                      {h.name}
                    </span>
                  ))}
                  {groupHeads.length + sectionHeads.length === 0 && (
                    <span
                      className={`text-xs rounded-full px-2.5 py-0.5 ${
                        count === 0
                          ? 'text-slate-400 bg-slate-50 border border-slate-200/80'
                          : 'text-amber-800 bg-amber-50 border border-amber-200/80 font-medium'
                      }`}
                    >
                      {count === 0 ? 'ยังไม่มีผู้สังกัด' : 'ยังไม่ระบุหัวหน้า'}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="ตำแหน่งที่มากที่สุด"
          subtitle={`${data.roleKinds} ตำแหน่งในระบบ · แสดง 8 อันดับแรก`}
          icon={<UserCog className="w-4 h-4" />}
          className="xl:col-span-5"
          delay={220}
        >
          <ul className="space-y-2.5">
            {data.topRoles.map(([role, n]) => (
              <li key={role}>
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="text-slate-700 truncate">{role}</span>
                  <span className="tabular-nums font-medium text-slate-900 shrink-0">{n}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-400 to-blue-700"
                    style={{
                      width: barsReady ? `${(n / data.topRoles[0][1]) * 100}%` : '0%',
                      transition: 'width 0.8s cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
              </li>
            ))}
            {data.topRoles.length === 0 && (
              <li className="text-sm text-slate-400 py-4 text-center">ยังไม่มีข้อมูลตำแหน่ง</li>
            )}
          </ul>
        </Card>
      </div>

      {/* แถวท้าย: ปฏิบัติงานที่อื่น + ประวัติ */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card
          title="ปฏิบัติงานที่อื่น"
          subtitle="สังกัดกลุ่มงานแล้วแต่ปฏิบัติงานนอกพื้นที่"
          icon={<MapPin className="w-4 h-4" />}
          className="xl:col-span-6"
          delay={260}
        >
          {data.offsiteGroups.size === 0 ? (
            <div className="flex items-center gap-2.5 text-sm text-slate-500 py-4">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ทุกคนที่จัดสรรแล้วปฏิบัติงานตามสังกัด
            </div>
          ) : (
            <ul className="space-y-3">
              {Array.from(data.offsiteGroups.entries()).map(([loc, people]) => (
                <li key={loc} className="rounded-xl border border-amber-200/70 bg-amber-50/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-heading text-sm font-semibold text-amber-900 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{loc}</span>
                    </span>
                    <span className="text-xs font-medium text-amber-800 tabular-nums shrink-0">
                      {people.length} คน
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {people.map((p) => (
                      <span
                        key={p.id}
                        className="text-xs bg-white text-slate-700 border border-slate-200/80 rounded-full px-2.5 py-0.5"
                      >
                        {p.name}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="การเปลี่ยนแปลงล่าสุด"
          subtitle="บันทึกในเครื่องนี้ · ย้อนกลับได้ด้วย Ctrl+Z"
          icon={<History className="w-4 h-4" />}
          className="xl:col-span-6"
          delay={300}
        >
          {activity.length === 0 ? (
            <div className="flex items-center gap-2.5 text-sm text-slate-500 py-4">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              ยังไม่มีการเปลี่ยนแปลง เริ่มลากรายชื่อเข้ากลุ่มงานแล้วรายการจะแสดงที่นี่
            </div>
          ) : (
            <ol className="relative space-y-3 before:absolute before:left-[13px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
              {activity.slice(0, 8).map((entry) => {
                const meta = ACTIVITY_ICON[entry.kind];
                return (
                  <li key={entry.id} className="relative flex items-start gap-3">
                    <span
                      className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center shrink-0 ring-4 ring-white ${meta.tone}`}
                    >
                      {meta.icon}
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <p className="text-[13px] text-slate-800 leading-snug">{entry.text}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {formatRelativeThai(entry.ts)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
