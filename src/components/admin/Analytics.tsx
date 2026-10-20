import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Banknote, CalendarCheck, DoorOpen, MapPin } from 'lucide-react';
import type { Overview } from '@/lib/admin-metrics';
import { formatHour, formatINR } from '@/lib/turf';

export function Analytics({metrics}: {metrics: Overview}) {
  const cards = [
    {label: 'Total revenue', value: formatINR(metrics.revenue), detail: 'Paid & completed bookings', icon: Banknote},
    {label: 'Total bookings', value: metrics.bookings.toLocaleString('en-IN'), detail: 'All booking statuses', icon: CalendarCheck},
    {label: "Today’s check-ins", value: metrics.checkins.toLocaleString('en-IN'), detail: 'Granted entries · India time', icon: DoorOpen},
    {label: 'Active venues', value: metrics.venues.toLocaleString('en-IN'), detail: 'Your managed locations', icon: MapPin},
  ];
  const peak = Array.from({length: 24}, (_,hour) => ({hour: formatHour(hour).replace(':00',''), count: metrics.hours.find(h => h.hour === hour)?.count ?? 0}));
  return <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(c => <div key={c.label} className="rounded-lg border bg-card p-5"><div className="flex items-center justify-between"><h2 className="text-sm text-muted-foreground">{c.label}</h2><c.icon className="size-4 text-muted-foreground"/></div><p className="mt-4 font-mono text-3xl font-semibold tabular-nums">{c.value}</p><p className="mt-3 text-xs text-muted-foreground">{c.detail}</p></div>)}</div>
    <div className="mt-8 grid gap-8 xl:grid-cols-2">
      <section className="min-w-0"><div className="mb-6 flex items-center justify-between"><div><h2 className="font-semibold">Revenue trend</h2><p className="mt-1 text-xs text-muted-foreground">Revenue by booking date · all time</p></div><span className="flex items-center gap-2 text-xs text-muted-foreground"><span className="size-2 rounded-full bg-success"/>Revenue</span></div>
        {metrics.trend.length ? <ChartContainer className="h-64 w-full" config={{amount: {label: 'Revenue', color: 'var(--success)'}}}><LineChart data={metrics.trend} margin={{left: 0, right: 15, top: 10, bottom: 0}}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="date" tickFormatter={date => new Date(date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'})} tickLine={false} axisLine={false} minTickGap={35}/><YAxis tickFormatter={n => `₹${n >= 1000 ? `${n/1000}k` : n}`} tickLine={false} axisLine={false} width={55}/><ChartTooltip content={<ChartTooltipContent formatter={value => formatINR(Number(value))}/>}/><Line type="monotone" dataKey="amount" stroke="var(--success)" strokeWidth={2.5} dot={{r:3}} isAnimationActive={false}/></LineChart></ChartContainer> : <EmptyChart text="No paid or completed bookings yet"/>}
      </section>
      <section className="min-w-0"><h2 className="font-semibold">Peak booking hours</h2><p className="mb-6 mt-1 text-xs text-muted-foreground">Booked slots by hour · excludes cancellations</p><ChartContainer className="h-64 w-full" config={{count: {label:'Bookings', color: 'var(--accent)'}}}><BarChart data={peak} margin={{left:0,right:10,top:10,bottom:0}}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="hour" tickLine={false} axisLine={false} interval={3}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} width={35}/><ChartTooltip content={<ChartTooltipContent/>}/><Bar dataKey="count" fill="var(--accent)" radius={[3,3,0,0]} isAnimationActive={false}/></BarChart></ChartContainer></section>
    </div>
    {metrics.venues === 0 && <div className="mt-8 border-t py-6"><h2 className="font-medium">No venues assigned</h2><p className="mt-1 text-sm text-muted-foreground">An administrator needs to assign your venue access.</p></div>}
  </>;
}
function EmptyChart({text}: {text: string}) {return <div className="flex h-64 items-center justify-center border-b border-dashed text-sm text-muted-foreground">{text}</div>;}