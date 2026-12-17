import { KeyboardEvent, ReactNode, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, MapPin, TriangleAlert } from 'lucide-react';
import { getLeadershipRank, getStaffTypeColor, STAFF_TYPE_COLORS } from '../constants/divisions';
import { Division, StaffMember } from '../types';

interface DashboardViewProps {
  divisions: Division[];
  staff: StaffMember[];
  onOpenDivision: (divisionId: string) => void;
  onOpenPending: () => void;
  onOpenReport: () => void;
  onOpenStaff: (member: StaffMember) => void;
}

const NO_TYPE = 'ไม่ระบุประเภท';
const typeOf = (s: StaffMember) => (s.staffType || '').trim() || NO_TYPE;
const isOffsite = (s: StaffMember) => Boolean((s.workLocation || '').trim());

const PANEL = 'bg-white border border-slate-200 rounded-2xl';

interface Tip {
  member: StaffMember;
  x: number;
  y: number;
}

/** แถวของช่องสี 1 ช่อง = 1 คน ใช้ปุ่มลูกศรเลื่อนระหว่างช่องได้ */
function Seats({
  members,
  focusType,
  onTip,
  onOpen,
}: {
  members: StaffMember[];
  focusType: string | null;
  onTip: (tip: Tip | null) => void;
  onOpen: (member: StaffMember) => void;
}) {
  const [active, setActive] = useState(0);
  const current = Math.min(active, members.length - 1);

  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.max(0, Math.min(members.length - 1, current + step));
    setActive(next);
    (e.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };

  const show = (member: StaffMember, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    onTip({ member, x: r.left + r.width / 2, y: r.top });
  };

  return (
    <div className="flex flex-wrap gap-1" onKeyDown={move}>
      {members.map((m, i) => {
        const color = getStaffTypeColor(m.staffType);
        const offsite = m.divisionId !== 'unassigned' && isOffsite(m);
        const dimmed = focusType !== null && typeOf(m) !== focusType;
        return (
          <button
            key={m.id}
            type="button"
            tabIndex={i === current ? 0 : -1}
            aria-label={[m.name, m.role, m.staffType, m.leadershipRole, offsite ? `ปฏิบัติงานที่ ${m.workLocation}` : '']
              .filter(Boolean)
              .join(' ')}
            onClick={() => onOpen(m)}
            onMouseEnter={(e) => show(m, e.currentTarget)}
            onMouseLeave={() => onTip(null)}
            onFocus={(e) => {
              setActive(i);
              show(m, e.currentTarget);
            }}
            onBlur={() => onTip(null)}
            className={`w-4 h-4 transition-[opacity,transform] hover:scale-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              m.leadershipRole ? 'rounded-full ring-2 ring-offset-1 ring-slate-800' : 'rounded-[4px]'
            } ${dimmed ? 'opacity-15' : ''}`}
            style={
              offsite
                ? { border: `3px solid ${color}` }
                : { backgroundColor: color }
            }
          />
        );
      })}
    </div>
  );
}

export function DashboardView({
  divisions,
  staff,
  onOpenDivision,
  onOpenPending,
  onOpenReport,
  onOpenStaff,
}: DashboardViewProps) {
  const [focusType, setFocusType] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  const data = useMemo(() => {
    const regular = divisions.filter((d) => !d.isPool);
    const ids = new Set(regular.map((d) => d.id));
    const pending = staff.filter((s) => !ids.has(s.divisionId));
    const assigned = staff.length - pending.length;

    const count = new Map<string, number>();
    staff.forEach((s) => count.set(typeOf(s), (count.get(typeOf(s)) || 0) + 1));
    const known = Object.keys(STAFF_TYPE_COLORS);
    const types = [
      ...known.filter((t) => count.has(t)),
      ...Array.from(count.keys()).filter((t) => !known.includes(t)),
    ].map((label) => ({ label, value: count.get(label) || 0 }));

    // เรียงช่องตามหัวหน้าก่อน แล้วตามประเภท เพื่อให้สีเดียวกันอยู่ติดกัน
    const order = new Map(types.map((t, i) => [t.label, i]));
    const sortSeats = (list: StaffMember[]) =>
      [...list].sort(
        (a, b) =>
          getLeadershipRank(a.leadershipRole) - getLeadershipRank(b.leadershipRole) ||
          (order.get(typeOf(a)) ?? 0) - (order.get(typeOf(b)) ?? 0)
      );

    const groups = regular.map((div) => {
      const members = staff.filter((s) => s.divisionId === div.id);
      const sections = div.sections || [];
      const secIds = new Set(sections.map((s) => s.id));
      const loose = members.filter((m) => !m.sectionId || !secIds.has(m.sectionId));
      const rows = sections.map((sec) => ({
        id: sec.id,
        name: sec.name,
        members: sortSeats(members.filter((m) => m.sectionId === sec.id)),
      }));
      if (loose.length > 0 || sections.length === 0) {
        rows.unshift({ id: '', name: sections.length ? 'ไม่ระบุฝ่าย' : '', members: sortSeats(loose) });
      }
      return { div, members, rows, heads: sortSeats(members.filter((m) => m.leadershipRole)) };
    });

    const roleMap = new Map<string, Map<string, number>>();
    staff.forEach((s) => {
      const role = (s.role || '').trim() || 'ไม่ระบุตำแหน่ง';
      const row = roleMap.get(role) || new Map<string, number>();
      row.set(typeOf(s), (row.get(typeOf(s)) || 0) + 1);
      roleMap.set(role, row);
    });
    const roles = Array.from(roleMap.entries())
      .map(([role, byType]) => ({
        role,
        byType,
        total: Array.from(byType.values()).reduce((a, b) => a + b, 0),
      }))
      .sort((a, b) => b.total - a.total || a.role.localeCompare(b.role, 'th'));

    const offsite = new Map<string, StaffMember[]>();
    staff
      .filter((s) => ids.has(s.divisionId) && isOffsite(s))
      .forEach((s) => {
        const loc = s.workLocation!.trim();
        offsite.set(loc, [...(offsite.get(loc) || []), s]);
      });

    return { regular, pending: sortSeats(pending), assigned, types, groups, roles, offsite };
  }, [divisions, staff]);

  const total = staff.length;
  const pendingCount = data.pending.length;
  const percent = total ? Math.floor((data.assigned / total) * 100) : 0;
  const maxCell = Math.max(1, ...data.roles.flatMap((r) => Array.from(r.byType.values())));

  const empty = data.groups.filter((g) => g.members.length === 0);
  const noHead = data.groups.filter((g) => g.members.length > 0 && g.heads.length === 0);
  const names = (list: typeof data.groups) => `กลุ่มงานที่ ${list.map((g) => g.div.num).join(', ')}`;
  const checks: Array<{ title: string; detail: string }> = [];
  if (pendingCount > 0)
    checks.push({ title: `${pendingCount} คนยังไม่มีกลุ่มงาน`, detail: 'คลิกช่องสีเพื่อกำหนดทีละคน หรือลากวางบนบอร์ด' });
  if (empty.length > 0) checks.push({ title: `${empty.length} กลุ่มงานยังไม่มีคน`, detail: names(empty) });
  if (noHead.length > 0) checks.push({ title: `${noHead.length} กลุ่มงานยังไม่มีหัวหน้า`, detail: names(noHead) });

  if (total === 0) {
    return (
      <div className={`${PANEL} p-12 text-center`}>
        <h1 className="font-heading text-xl font-semibold text-slate-900">ยังไม่มีรายชื่อ</h1>
        <p className="mt-2 text-sm text-slate-500">กด “เพิ่มเจ้าหน้าที่” หรือ “นำเข้า” ที่แถบด้านบนเพื่อเริ่มต้น</p>
      </div>
    );
  }

  const button =
    'inline-flex items-center gap-2 font-heading text-sm font-medium px-4 py-2.5 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

  const sectionTitle = (title: string, note?: ReactNode) => (
    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
      <h2 className="font-heading text-base font-semibold text-slate-900">{title}</h2>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* สถานะการจัดสรร */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-2">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold text-slate-900 tabular-nums">
            {pendingCount > 0 ? `รอจัดสรร ${pendingCount} จาก ${total} คน` : `จัดสรรครบทั้ง ${total} คน`}
          </h1>
          <div className="mt-3 flex items-center gap-3">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label="สัดส่วนที่จัดสรรแล้ว"
              className="h-2 w-56 sm:w-80 rounded-full bg-slate-200 overflow-hidden"
            >
              <div className="h-full rounded-full bg-blue-600 transition-[width] duration-500" style={{ width: `${percent}%` }} />
            </div>
            <span className="text-sm text-slate-600 tabular-nums">จัดสรรแล้ว {percent}%</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {pendingCount > 0 && (
            <button type="button" onClick={onOpenPending} className={`${button} bg-blue-700 hover:bg-blue-800 text-white`}>
              จัดสรรบนบอร์ด <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button type="button" onClick={onOpenReport} className={`${button} bg-white hover:bg-slate-50 text-slate-700 border border-slate-200`}>
            <FileText className="w-4 h-4" /> ดูรายงาน
          </button>
        </div>
      </div>

      {/* ผังกำลังคน */}
      <section className={`${PANEL} overflow-hidden`} aria-label="ผังกำลังคน">
        <div className="px-5 py-4 border-b border-slate-200 space-y-2">
          <div className="flex flex-wrap gap-2">
            {data.types.map((t) => {
              const on = focusType === t.label;
              return (
                <button
                  key={t.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFocusType(on ? null : t.label)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    on ? 'border-slate-800 bg-slate-100' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-3 h-3 rounded-[3px]" style={{ backgroundColor: getStaffTypeColor(t.label) }} />
                  <span className="text-slate-700">{t.label}</span>
                  <strong className="font-heading font-semibold text-slate-900 tabular-nums">{t.value}</strong>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500">
            1 ช่อง = 1 คน คลิกเพื่อแก้ไข วงกลมมีขอบคือหัวหน้า ช่องโปร่งคือปฏิบัติงานที่อื่น กดประเภทด้านบนเพื่อเน้นสี
          </p>
        </div>

        {pendingCount > 0 && (
          <div className="px-5 py-4 bg-amber-50 border-b border-amber-200">
            <div className="flex items-baseline justify-between mb-2.5">
              <h2 className="font-heading text-sm font-semibold text-slate-900">รอจัดสรร</h2>
              <span className="font-heading font-semibold text-amber-700 tabular-nums">{pendingCount} คน</span>
            </div>
            <Seats members={data.pending} focusType={focusType} onTip={setTip} onOpen={onOpenStaff} />
          </div>
        )}

        <ul className="divide-y divide-slate-200">
          {data.groups.map((g) => (
            <li key={g.div.id} className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)_4.5rem] gap-x-5 gap-y-2 px-5 py-3.5">
              <div className="flex gap-3 min-w-0">
                <span className="font-heading text-lg font-semibold text-blue-700 w-5 shrink-0 tabular-nums">{g.div.num}</span>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenDivision(g.div.id)}
                    className="text-left text-sm font-medium text-slate-900 hover:text-blue-700 hover:underline underline-offset-4"
                  >
                    {g.div.name}
                  </button>
                  {g.heads.length > 0 && (
                    <p className="text-xs text-slate-500 mt-0.5">หัวหน้า {g.heads.map((h) => h.name).join(', ')}</p>
                  )}
                </div>
              </div>
              <div className="order-last col-span-2 pl-8 md:order-none md:col-span-1 md:pl-0 space-y-2 min-w-0 self-center">
                {g.members.length === 0 && g.rows.every((r) => !r.name) ? (
                  <div className="h-4 rounded-[4px] border border-dashed border-slate-300" aria-label="ยังไม่มีคน" />
                ) : (
                  g.rows.map((row) => (
                    <div key={row.id} className={row.name ? 'sm:grid sm:grid-cols-[9rem_minmax(0,1fr)] gap-3 items-center' : ''}>
                      {row.name && <p className="text-xs text-slate-600 truncate" title={row.name}>{row.name}</p>}
                      {row.members.length > 0 ? (
                        <Seats members={row.members} focusType={focusType} onTip={setTip} onOpen={onOpenStaff} />
                      ) : (
                        <div className="h-4 rounded-[4px] border border-dashed border-slate-300" aria-label="ยังไม่มีคน" />
                      )}
                    </div>
                  ))
                )}
              </div>
              <p className="text-right self-start md:self-center text-sm text-slate-500 tabular-nums">
                <strong className="font-heading text-lg font-semibold text-slate-900">{g.members.length}</strong> คน
              </p>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_24rem] gap-6 items-start">
        {/* ตำแหน่ง x ประเภท */}
        <section className={`${PANEL} p-5 min-w-0`}>
          {sectionTitle('ตำแหน่งแยกตามประเภท', `${data.roles.length} ตำแหน่ง`)}
          <div className="overflow-x-auto subtle-scrollbar">
            <table className="w-full text-sm border-separate border-spacing-y-0.5">
              <thead>
                <tr className="text-xs text-slate-500">
                  <th className="text-left font-medium py-2">ตำแหน่ง</th>
                  {data.types.map((t) => (
                    <th key={t.label} className="font-medium px-2 py-2 w-24 align-bottom">{t.label}</th>
                  ))}
                  <th className="text-right font-medium py-2 w-14">รวม</th>
                </tr>
              </thead>
              <tbody>
                {data.roles.map((r) => (
                  <tr key={r.role}>
                    <th scope="row" className="text-left font-normal text-slate-700 py-1 pr-3">{r.role}</th>
                    {data.types.map((t) => {
                      const n = r.byType.get(t.label) || 0;
                      return (
                        <td key={t.label} className="relative text-center tabular-nums px-2">
                          {n > 0 && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-1 inset-y-0 rounded-md"
                              style={{ backgroundColor: getStaffTypeColor(t.label), opacity: 0.1 + 0.25 * (n / maxCell) }}
                            />
                          )}
                          <span className={`relative ${n ? 'font-medium text-slate-900' : 'text-slate-300'}`}>{n || '–'}</span>
                        </td>
                      );
                    })}
                    <td className="text-right font-heading font-semibold text-slate-900 tabular-nums">{r.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-6 min-w-0">
          <section className={`${PANEL} p-5`}>
            {sectionTitle('สิ่งที่ต้องทำต่อ')}
            {checks.length === 0 ? (
              <p className="flex gap-2 text-sm text-slate-700">
                <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                ทุกคนมีกลุ่มงาน และทุกกลุ่มมีหัวหน้าแล้ว พิมพ์รายงานได้เลย
              </p>
            ) : (
              <ul className="space-y-3">
                {checks.map((c) => (
                  <li key={c.title} className="flex gap-2.5">
                    <TriangleAlert className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">{c.title}</p>
                      <p className="text-xs text-slate-500">{c.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.offsite.size > 0 && (
            <section className={`${PANEL} p-5`}>
              {sectionTitle('ปฏิบัติงานที่อื่น')}
              <ul className="space-y-3">
                {Array.from(data.offsite.entries()).map(([loc, people]) => (
                  <li key={loc}>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                      <MapPin className="w-3.5 h-3.5 text-amber-600" /> {loc}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{people.map((p) => p.name).join(', ')}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {tip && (
        <div
          aria-hidden="true"
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full rounded-lg bg-slate-900 text-white text-xs px-3 py-2 shadow-lg whitespace-nowrap"
          style={{ left: Math.min(Math.max(tip.x, 130), window.innerWidth - 130), top: tip.y - 8 }}
        >
          <p className="font-semibold">{tip.member.name}</p>
          <p className="opacity-80">{tip.member.role || 'ไม่ระบุตำแหน่ง'}</p>
          <p className="opacity-80">{typeOf(tip.member)}</p>
        </div>
      )}
    </div>
  );
}
